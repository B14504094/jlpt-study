"""
Measures the finished recordings: does the pitch fall after the right mora, and nowhere else?

  python -I scripts/audio/melody.py                     every word on its own and every very short line
  python -I scripts/audio/melody.py --sentences 500     a sample of the longer lines (0: all of them)
  python -I scripts/audio/melody.py --only 駅,秋         these words, mora by mora
  … --level N5,N4   … --list   … --repair              only these levels; names all; looks for a right melody for the wrong ones
  python -I scripts/audio/melody.py --test              30 words that are surely right and 30 that are surely wrong

The pitch comes from the sound (Praat, through praat-parselmouth), never from the settings; the engine is only asked how long
each mora lasts, so it has to run (see README.md here). The same query gives the same sound to the byte, so the moras lie
exactly there in the file. Exit code 1 when more is wrong than allowed; the list is in .audio/melody.json.
"""
import json, os, random, re, sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import av
import numpy as np
import parselmouth
from readings import Text, load
from record import VOICES, query_of

# The MP3 encoder and decoder put this much silence before the sound (seconds).
DELAY = 0.0501
STEP = 0.005
# Semitones above 100 Hz: where each voice lies, from its lowest calm speech to its highest.
VOICE = {'N': (6, 19), 'F': (9, 24), 'F2': (8, 23), 'M': (-4, 13), 'M2': (-4, 13)}

# ---------- the sound ----------
def decode(path):
    with av.open(path) as f:
        rate = f.streams.audio[0].codec_context.sample_rate
        return np.concatenate([x.to_ndarray().reshape(-1) for x in f.decode(audio=0)]).astype(np.float64), rate

def pitch(sound, rate, speaker, delay):
    """The pitch every 5 ms in semitones above 100 Hz (nan: no voice), and the loudness in dB."""
    low, high = VOICE[speaker]
    floor, ceiling = 100 * 2 ** ((low - 7) / 12), 100 * 2 ** ((high + 7) / 12)
    p = parselmouth.Sound(sound, rate).to_pitch_ac(time_step=STEP, pitch_floor=floor, pitch_ceiling=ceiling, octave_jump_cost=0.6, voicing_threshold=0.4)
    t, f = p.xs(), p.selected_array['frequency'].copy()
    half = int(0.02 * rate)
    loud = np.full(len(t), -99.0)
    around = int(0.06 * rate)
    padded = np.concatenate([np.zeros(around), sound, np.zeros(2 * around)])
    for i in range(len(t)):
        at = int(t[i] * rate) + around
        loud[i] = 20 * np.log10(np.sqrt((padded[at - half:at + half] ** 2).mean()) + 1e-6)
        if not f[i]:
            continue
        # Read too high or too low? The harmonics say so: at half the pitch and at one and a half times the pitch there is
        # nothing when it is right. (Eight periods long, so that they stand apart.)
        n = min(around, int(4 * rate / f[i]))
        spectrum = np.abs(np.fft.rfft(padded[at - n:at + n] * np.hanning(2 * n), 8192))
        def db(x):
            k = x * 8192 / rate
            return 20 * np.log10(spectrum[int(k * 0.94):int(k * 1.06) + 2].max() + 1e-9)
        st = 12 * np.log2(f[i] / 100)
        if st > low + 3 and max(db(f[i] / 2), db(f[i] * 1.5)) > max(db(f[i]), db(f[i] * 2)) - 15:
            f[i] /= 2
        elif st < low + 1 and max(db(f[i]), db(f[i] * 3)) < max(db(f[i] * 2), db(f[i] * 4)) - 18:
            f[i] *= 2
    s = np.full(len(t), np.nan)
    s[f > 0] = 12 * np.log2(f[f > 0] / 100)
    # A piece of less than 15 ms, or one far away from both its neighbours, is no melody.
    i = 0
    while i < len(s):
        if np.isnan(s[i]):
            i += 1
            continue
        j = i + 1
        while j < len(s) and not np.isnan(s[j]) and abs(s[j] - s[j - 1]) < 3:
            j += 1
        if j - i < 3:
            s[i:j] = np.nan
        i = j
    return t - delay, s, loud

# ---------- where the moras are ----------
def timeline(phrases, speed):
    """Start of the consonant, start of the vowel and end of every mora, as the engine lays them out (frames of 1/93.75 s)."""
    frames = lambda s: int(np.rint(s / speed * 93.75))
    at, out = frames(0.1), []
    for k, a in enumerate(phrases):
        moras = []
        for m in a['moras']:
            c, v = frames(m['consonant_length'] or 0), frames(m['vowel_length'])
            moras.append((at / 93.75, (at + c) / 93.75, (at + c + v) / 93.75))
            at += c + v
        if a['is_interrogative']:
            at += frames(0.15)
        if a['pause_mora']:
            at += frames(a['pause_mora']['vowel_length'])
        out.append(moras)
    return out

# ---------- what is heard ----------
class Mora:
    """What is heard in one mora, in semitones: the loud part counts more than the quiet end."""
    def __init__(self, x, loud, creak):
        weight = 10 ** (loud / 20)
        near = np.abs(x - np.median(x)) <= 6
        if near.mean() > 0.65:
            x, weight = x[near], weight[near]
        order = np.argsort(x)
        share = np.cumsum(weight[order]) / weight.sum()
        at = lambda q: float(x[order][min(np.searchsorted(share, q), len(x) - 1)])
        self.top, self.mid, self.low = at(0.8), at(0.5), at(0.2)
        self.end = float(np.median(x[-max(2, len(x) // 4):]))
        self.creak = creak

LATE = 1.3
VOICELESS = {'k', 'ky', 's', 'sh', 't', 'ty', 'ch', 'ts', 'h', 'hy', 'f', 'p', 'py'}
BEGUN = 0.8
SONORANT = {'n', 'm', 'r', 'y', 'w', 'ny', 'my', 'ry'}

def heard(phrase, moras, t, s, loud, speaker):
    """Every mora of an accent phrase, or None where no voice is heard (a voiceless vowel, a breath)."""
    floor = VOICE[speaker][0] - 2
    peak = np.nanmax(loud)
    out = []
    for i, (m, (c, v, e)) in enumerate(zip(phrase['moras'], moras)):
        # The fall after the accent is often heard in the consonant already (はさ|む).
        start = c if m['consonant'] in SONORANT and i >= phrase['accent'] else v
        k = (t >= start) & (t < e) & ~np.isnan(s) & (loud > peak - 27)
        x, l = s[k], loud[k]
        # A creaky voice has no melody any more: it is heard as low. (A few stray frames beside a clear voice are nothing.)
        clear = x >= floor
        if clear.sum() >= 4 and clear.sum() >= len(x) / 3:
            out.append(Mora(x[clear], l[clear], False))
        elif len(x) >= max(4, ((t >= v) & (t < e)).sum() / 3):
            out.append(Mora(np.full(4, float(floor)), np.zeros(4), True))
        else:
            out.append(None)
    return out

def second_half(moras, i):
    """Is mora i the second half of a long syllable (おかあさん, でんき, かいしゃ)? The voice may still be high there."""
    m, b = moras[i], moras[i - 1]
    return m['text'] in ('ン', 'ッ', 'ー') or not m['consonant'] and (m['vowel'] == b['vowel'] or m['vowel'] in 'iu' and b['vowel'] in 'aoue')

def back_up(phrase, moras, t, s, loud, speaker):
    """After the fall: how far does the voice come back up, where it can still be heard well, and to which height?"""
    a = phrase['accent']
    if a >= len(moras):
        return 0, 0
    # The vowels only: on a consonant (る, つ) the voice dips for a moment by itself.
    vowel = np.zeros(len(t), bool)
    for (_, v, e) in moras[a:]:
        vowel |= (t >= v + 0.01) & (t < e)
    x = s[vowel & (s >= VOICE[speaker][0] - 2) & (loud > np.nanmax(loud) - 16)]
    if len(x) < 8:
        return 0, 0
    # (Five frames together, 25 ms. A creak is left out: from there to the lowest clear voice is no rise.)
    calm = np.array([np.median(x[i:i + 5]) for i in range(len(x) - 4)]).clip(VOICE[speaker][0])
    rise = calm - np.minimum.accumulate(calm)
    return float(rise.max()), float(calm[rise.argmax()])

def breaks(phrase, moras, h, t, s, loud):
    """The engine was not sure whether the last vowel has a voice, and the voice breaks there: up to the height of the accent."""
    if not 0 < phrase['moras'][-1]['pitch'] < 4.5:
        return False
    x = s[(t >= moras[-1][0]) & (t < moras[-1][2]) & ~np.isnan(s) & (loud > np.nanmax(loud) - 16)]
    if len(x) < 6:
        return False
    calm = np.array([np.median(x[i:i + 3]) for i in range(len(x) - 2)])
    rise = calm - np.minimum.accumulate(calm)
    tops = [m.top for m in h[:-1] if m]
    return rise.max() >= 5 and (not tops or max(tops) - calm[rise.argmax()] < 4)

def last_mora(phrase, moras, h, t, s, loud, speaker):
    """What happens inside the last mora, also when little of it is heard."""
    low, high = VOICE[speaker]
    a, n = phrase['accent'], len(moras)
    clear = ~np.isnan(s) & (s >= low - 2) & (s < high + 3.5)
    if a < n:
        # As high as the accent again, after it was low (or after a pause).
        x = s[clear & (t >= moras[-1][1] + 0.005) & (t < moras[-1][2]) & (loud > np.nanmax(loud) - 20)]
        if len(x) < 4 or not h[a - 1]:
            return ''
        calm = np.array([np.median(x[i:i + 3]) for i in range(len(x) - 2)])
        earlier = s[clear & (t >= moras[a][0]) & (t < moras[-1][1])]
        least = min([h[a - 1].end] + ([np.percentile(earlier, 10)] if len(earlier) > 4 else []))
        rise = calm - np.minimum(np.minimum.accumulate(calm), least)
        i = int(rise.argmax())
        return f'ends as high as the accent, {rise[i]:.1f} up' if rise[i] >= 3 and calm[i] > h[a - 1].top - 1.5 else ''
    # Flat: down inside the last mora. (A whole octave is a creak.)
    near = clear & (loud > np.nanmax(loud) - 14)
    x = s[near & (t >= moras[-1][1]) & (t < moras[-1][2])]
    before = s[near & (t >= moras[-2][1]) & (t < moras[-1][1])]
    if len(x) < 8 or len(before) < 5:
        return ''
    fall = np.percentile(before, 75) - np.median(x[len(x) // 2:])
    return f'falls {fall:.1f} inside the last mora' if 6 <= fall < 10.5 else ''

def judge_among(phrase, h, ends):
    """
    One phrase of a longer line. In running speech a fall may be small, late, or lost after another one, and a question goes
    up at its end. What stays wrong is a clear rise where the voice should fall, and a last mora that squeaks.
    """
    n, a = len(h), phrase['accent'] - 1
    if phrase['is_interrogative']:
        n -= 1
    known = [i for i in range(n) if h[i] and not h[i].creak]
    if len(known) < 2:
        return ''
    before, last = known[-2:]
    # (いや: from a low first mora to a high second one is how it should be.)
    if ends and last == n - 1 and (last > 1 or a < last) and h[last].mid - max(h[i].mid for i in known[:-1]) >= 3 and h[last].mid - h[before].mid >= 5:
        return f'squeaks {h[last].mid - h[before].mid:.1f} up at the end'
    after = [i for i in known if i > a]
    if a in known and after and min(h[i].mid for i in after) - h[a].top >= 3:
        return f'rises {min(h[i].mid for i in after) - h[a].top:.1f} after the accent'
    return ''

def judge(phrase, h, up):
    """What is wrong with the melody of a word on its own, or ''. The accent is the mora after which it falls; the last one: it does not fall."""
    n, accent = len(h), phrase['accent']
    known = [i for i in range(n) if h[i]]
    if n < 2:
        return ''
    if not known:
        return 'no voice'
    last = known[-1]
    if accent >= n:
        # Flat, or falling only on what follows. A voice sinks slowly by itself: only a step is a fall. A creaky end is none.
        for i, j in zip(known, known[1:]):
            step = h[i].mid - h[j].mid
            if step >= 4 and not h[j].creak and not (i == 0 and n > 2):
                return f'falls {step:.1f} after mora {i + 1}'
        clear = [i for i in known if not h[i].creak]
        if len(clear) > 1:
            if max(h[i].mid for i in clear[1 if n > 2 else 0:]) - h[clear[-1]].mid >= 7:
                return 'sinks too far'
            rise = h[clear[-1]].mid - h[clear[-2]].mid
            if rise >= (8 if clear[-1] == 1 else 4.5):
                return f'leaps up {rise:.1f} at the end'
        return ''
    a = accent - 1
    after = [i for i in known if i > a]
    if not h[a]:
        # Its vowel is voiceless: the next ones have to be low already.
        if len(after) > 1 and h[after[-1]].mid - h[after[0]].mid >= 3.5:
            return f'leaps up {h[after[-1]].mid - h[after[0]].mid:.1f} at the end'
        return ''
    top = h[a].top
    for i in known:
        if i < a and h[i].mid - max(h[j].top for j in known if i < j <= a) >= (4.5 if i else 6):
            return f'falls too early, after mora {i + 1}'
    if not after:
        # The next vowel is voiceless: the voice has to be on its way down before it.
        inside = top - h[a].end
        return '' if inside >= 1 else f'no fall heard ({inside:.1f} inside the mora)'
    low = min(h[i].low for i in after)
    # Low, and then nearly as high as the accent again. (To the middle is no harm: the voice settles where it should be.)
    if up[0] >= 3.5 and top - up[1] < 4:
        return f'comes back up {up[0]:.1f}'
    late = max(h[i].mid for i in after) - top
    if late >= 1.5:
        return f'rises {late:.1f} after the accent'
    fall = min(top - low, max(top - h[last].mid, top - h[last].end))
    if fall < 1.8:
        return f'falls only {fall:.1f}'
    # By the end of the next mora it is on its way down (when that is the second half of a long syllable: it has begun there, and it is down by the one after it).
    next_one = a + 1
    if second_half(phrase['moras'], next_one) and next_one + 1 < n:
        # (Into a voiced consonant the fall is heard as a glide; before a voiceless one nothing is left to hear it in.)
        if (phrase['moras'][next_one + 1]['consonant'] or 'k') in VOICELESS and h[next_one] and max(top, h[next_one].top) - h[next_one].end < BEGUN:
            return f'stays up to the end of mora {next_one + 1}'
        next_one += 1
    if h[next_one] and top - min(h[next_one].end, h[next_one].low) < LATE:
        return f'falls too late, {top - min(h[next_one].end, h[next_one].low):.1f} by the end of mora {next_one + 1}'
    return ''

def faults(speaker, phrases, speed, sound, rate, delay=DELAY):
    """What is wrong with one recording: a list, empty when its melody is right."""
    return found(speaker, phrases, speed, *pitch(sound, rate, speaker, delay))

def found(speaker, phrases, speed, t, s, loud):
    out = []
    for k, (a, moras) in enumerate(zip(phrases, timeline(phrases, speed))):
        h = heard(a, moras, t, s, loud, speaker)
        if len(phrases) > 1 or a['is_interrogative']:
            what = judge_among(a, h, bool(a['pause_mora']) or k == len(phrases) - 1)
        else:
            what = judge(a, h, back_up(a, moras, t, s, loud, speaker))
            if not what and breaks(a, moras, h, t, s, loud):
                what = 'the voice breaks at the end'
            if not what and len(h) > 1:
                what = last_mora(a, moras, h, t, s, loud, speaker)
            if not what and a['accent'] >= len(h) > 1 and 0 < a['moras'][-1]['pitch'] < 4.5 and (not h[-1] or h[-1].creak):
                what = 'the voice is lost at the end'
        if what:
            out.append(what)
    return out

def check(job):
    file, speaker, phrases, speed = job
    try:
        return faults(speaker, phrases, speed, *decode(os.path.join('audio', file)))
    except Exception as e:
        return [f'cannot be read: {e}']

def queries(items, corrections, melodies):
    with ThreadPoolExecutor(6) as e:
        return list(e.map(lambda t: query_of(t, corrections, melodies), items))

def measure(items, corrections, melodies={}):
    """[(item, what is wrong)] for all of them."""
    jobs = [(t['file'], t['speaker'], *q) for t, q in zip(items, queries(items, corrections, melodies))]
    with ProcessPoolExecutor(min(8, os.cpu_count() or 4)) as e:
        return list(zip(items, e.map(check, jobs, chunksize=40)))

# Judged by eye from their curves, before the check was written. The wrong ones are what the engine says by itself.
RIGHT = ('種 本国 ねこ 結構 お姉さん 白い 将来 態度 白 会社員 器具 独自 絵画 プレゼント 主人 雲 赤ちゃん 討論 万歳 うっかり '
         '電源 温暖 着替え 木綿 貯金 多忙 矛盾 値 平等 予報').split()
WRONG = ('駅 秋 席 元気 天気 電気 荷物 誰か カフェ バイク テープ 息 涙 選手 歌手 解く 文句 キャンプ スープ '
         '湾 未練 ドア ニュアンス 産婦人科 宿泊 友達 武器 片付ける 理論 門').split()

def repair(items, corrections, melodies):
    """Looks for a right melody for each, and gives those that have one a new name (npm run audio:list, record.py --tidy)."""
    from record import right_take, save
    retakes = load('src/data/retakes.json', {})
    names, left = {}, []
    def one(t):
        tried = []
        return t, right_take(t, corrections, tried), tried
    with ThreadPoolExecutor(3) as e:
        for i, (t, found, tried) in enumerate(e.map(one, items), 1):
            if found and not found[0] and t['key'] not in melodies:
                # Right as it is (a list from before a change of the rules).
                names['as it is'] = names.get('as it is', 0) + 1
            elif found:
                names[found[0]] = names.get(found[0], 0) + 1
                melodies.pop(t['key'], None)
                if found[0]:
                    melodies[t['key']] = found[0]
                retakes[t['key']] = retakes.get(t['key'], 1) + 1
            else:
                left.append(t | dict(tried=[(name, wrong) for name, wrong, *_ in tried]))
            if i % 100 == 0 or i == len(items):
                save('content/audio/melodies.json', melodies)
                save('src/data/retakes.json', retakes)
                print(f'{i}/{len(items)} looked for, {len(left)} not found', flush=True)
    with open('.audio/melody-left.json', 'w', encoding='utf8') as f:
        json.dump(left, f, ensure_ascii=False, indent=0)
    print('repaired', sum(names.values()), dict(sorted(names.items(), key=lambda x: -x[1])))
    for t in left:
        print('not repaired:', t['level'], t['speaker'], Text(t['markup']).plain, '; '.join(t['wrong']) if 'wrong' in t else '; '.join(t['tried'][0][1]))

def short(t):
    """A word on its own, or a line of one word (はい。)."""
    return t['kind'] == 'word' or len(re.sub('[。、？！…・]', '', Text(t['markup']).plain)) <= 5

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    option = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv and sys.argv.index(k) + 1 < len(sys.argv) else None
    texts = load('.audio/texts.json', [])
    corrections = load('content/audio/corrections.json', {})
    words = {}
    for t in texts:
        if t['kind'] == 'word' and t['speaker'] == 'N':
            words.setdefault(Text(t['markup']).plain, t)
    if '--test' in sys.argv:
        from record import RATE, mp3, say
        import tempfile
        right = [w for w, f in measure([words[w] for w in RIGHT], corrections) if f]
        wrong = []
        for w in WRONG:
            t = words[w]
            phrases, speed = query_of(t, corrections)
            path = os.path.join(tempfile.gettempdir(), 'melody-test.mp3')
            with open(path, 'wb') as f:
                f.write(mp3(say(phrases, speed, VOICES['N'][0])))
            if not faults('N', phrases, speed, *decode(path)):
                wrong.append(w)
        print(f'{len(RIGHT) - len(right)} of {len(RIGHT)} right ones pass', [Text(t['markup']).plain for t in right])
        print(f'{len(WRONG) - len(wrong)} of {len(WRONG)} wrong ones are found', wrong)
        sys.exit(1 if right or wrong else 0)
    only, many = option('--only'), option('--sentences')
    if only:
        items = [t for t in texts if Text(t['markup']).plain in only.split(',')]
    elif many is not None:
        longer = [t for t in texts if not short(t)]
        random.Random(int(option('--seed') or 1)).shuffle(longer)
        groups = {}
        for t in longer:
            groups.setdefault((t['level'], t['kind']), []).append(t)
        items = [t for g in groups.values() for t in g[:int(many) // len(groups) if int(many) else None]]
    else:
        items = [t for t in texts if short(t)]
    items = [t for t in items if os.path.exists(os.path.join('audio', t['file']))]
    if option('--level'):
        items = [t for t in items if t['level'] in option('--level').split(',')]
    melodies = load('content/audio/melodies.json', {})
    done = measure(items, corrections, melodies)
    bad = [(t, f) for t, f in done if f]
    with open('.audio/melody.json', 'w', encoding='utf8') as f:
        json.dump([t | dict(wrong=w) for t, w in bad], f, ensure_ascii=False, indent=0)
    for level in ('N5', 'N4', 'N3', 'N2', 'N1'):
        for kind in ('word', 'sentence', 'listening'):
            of = [f for t, f in done if (t['level'], t['kind']) == (level, kind)]
            if of:
                print(f'{level} {kind}: {sum(map(bool, of))} of {len(of)} wrong')
    print(f'{len(bad)} of {len(done)} wrong')
    if only or '--list' in sys.argv:
        for t, w in done:
            if w or only:
                print(t['level'], t['speaker'], Text(t['markup']).plain, t['file'], '; '.join(w) or 'right')
    if '--repair' in sys.argv:
        repair([t for t, _ in bad], corrections, melodies)
    allowed = 0 if any(t['level'] in ('N5', 'N4') and t['kind'] == 'word' for t, _ in bad) else 0.01 * len(done)
    sys.exit(1 if len(bad) > allowed else 0)
