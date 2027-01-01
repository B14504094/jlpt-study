"""
Makes the recordings that are missing: one small MP3 for each text of .audio/texts.json (npm run audio:list) that has no
file under audio/ yet. It can be stopped and run again at any time.

  python -I scripts/audio/record.py ["N[54] listening"] [--tidy]     (see README.md here)

--tidy also removes the files of texts that are gone.
"""
import copy, http.client, io, json, os, re, sys, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lameenc
import numpy as np
from readings import ENGINE, LOCAL, Text, load, post, sent

# VOICEVOX Nemo: the style of each part, and how fast that voice speaks by itself (morae a second).
VOICES = {
    'N': (10003, 7.1),  # 女声4, low and calm: the narrator, words and example sentences
    'F': (10005, 8.4),  # 女声1
    'F2': (10004, 7.6),  # 女声3
    'M': (10000, 8.3),  # 男声2
    'M2': (10001, 10.3),  # 男声1
}
# Morae a second: a little slower for N5 and N4, the pace of the test for the rest; words on their own are said clearly.
SPEED = {'N5': 6.3, 'N4': 6.8}
NORMAL = 7.5
WORD = {'N5': 5.8, 'N4': 5.8}
WORD_NORMAL = 6.3
RATE = 24000
KBPS = 32
LOUD = 10 ** (-20 / 20)

def synthesis(query, style):
    body = json.dumps(query)
    for i in range(5):
        try:
            c = getattr(LOCAL, 'c', None) or http.client.HTTPConnection(ENGINE, timeout=120)
            LOCAL.c = c
            c.request('POST', f'/synthesis?speaker={style}', body, {'Content-Type': 'application/json'})
            r = c.getresponse()
            wav = r.read()
            if r.status == 200:
                return np.frombuffer(wav[wav.index(b'data') + 8:], np.int16).astype(np.float32) / 32768
            raise ValueError(f'{r.status} {wav[:200]}')
        except (OSError, http.client.HTTPException):
            LOCAL.c = None
            time.sleep(1 + i)
    raise RuntimeError('synthesis')

def level(sound):
    """The same loudness for every voice: the mean of what is not silence, without clipping."""
    n = len(sound) // 480 * 480
    e = np.sqrt((sound[:n].reshape(-1, 480) ** 2).mean(1))
    voiced = e[e > 0.01]
    if not len(voiced):
        return sound
    s = sound * (LOUD / np.sqrt((voiced ** 2).mean()))
    # A soft knee above 0.7 instead of clipping.
    over = np.abs(s) > 0.7
    s[over] = np.sign(s[over]) * (0.7 + 0.25 * np.tanh((np.abs(s[over]) - 0.7) / 0.25))
    return s

def mp3(sound):
    e = lameenc.Encoder()
    e.set_bit_rate(KBPS)
    e.set_in_sample_rate(RATE)
    e.set_channels(1)
    e.set_quality(2)
    e.silence()
    return bytes(e.encode((sound * 32767).astype(np.int16).tobytes()) + e.flush())

def query_of(item, corrections, melodies={}):
    """What the engine is told to say: its accent phrases (moras with length and pitch), and the speed."""
    style, own = VOICES[item['speaker']]
    said = corrections.get(item['markup'])
    if said:
        phrases = post('/accent_phrases', text=said, speaker=style, is_kana='true')
    else:
        phrases = post('/accent_phrases', text=sent(Text(item['markup'])), speaker=style)
    if not phrases:
        raise ValueError('nothing to say: ' + item['markup'])
    pace = (WORD.get(item['level'], WORD_NORMAL) if item['kind'] == 'word' else SPEED.get(item['level'], NORMAL))
    take = melodies.get(item['key'])
    if take:
        phrases = next(b for name, b in takes(phrases, style) if name == take)
    return phrases, pace / own

# The narrator's voice is sometimes not sure whether the last vowel before a silence has a voice, and gives the average of a
# pitch and of none: 90 Hz, or 5. The pitch is the logarithm of the frequency; a right one is 4.7 (110 Hz) or more. The other
# voices are always sure.
IMPOSSIBLE = {10003: 4.7}
# The lowest each voice goes at the end of a line.
FLOOR = {10003: 4.85, 10005: 4.95, 10004: 5.1, 10000: 4.38, 10001: 4.55}
# How far a voice has come down on the last mora, 1, 2, 3 or more morae after the accent (what the engine says when it is sure).
DOWN = [0.38, 0.42, 0.5, 0.57]

def ended(phrases, style):
    """The same with a possible pitch where the engine gave none."""
    phrases = copy.deepcopy(phrases)
    least = IMPOSSIBLE.get(style, 0)
    for a in phrases:
        moras, accent = a['moras'], a['accent']
        for i, m in enumerate(moras):
            if not 0 < m['pitch'] < least:
                continue
            before = [x['pitch'] for x in moras[:i] if x['pitch'] >= least]
            if not before:
                m['pitch'] = 5.2
            elif i < accent:
                m['pitch'] = before[-1] - 0.05
            else:
                m['pitch'] = min(max(before) - DOWN[min(i - accent, 3)], before[-1] - 0.08)
            m['pitch'] = max(m['pitch'], FLOOR[style])
    return phrases

def kana(a):
    """An accent phrase in the notation of the engine: ア'_キ"""
    return ''.join(('_' if m['vowel'] in 'AIUEO' else '') + m['text'] + ("'" if i == a['accent'] else '') for i, m in enumerate(a['moras'], 1))

def carried(a, style, before='', after=''):
    """The melody the phrase has among other words: after コノ, or before ガ."""
    said = kana(a) if not after or a['accent'] < len(a['moras']) else kana(a).replace("'", '') + after + "'"
    if after and "'" in kana(a) and a['accent'] < len(a['moras']):
        said += after
    b = post('/accent_phrases', text=before + said, speaker=style, is_kana='true')[-1]
    b['moras'] = b['moras'][:len(a['moras'])]
    out = copy.deepcopy(a)
    for m, n in zip(out['moras'], b['moras']):
        m['pitch'] = n['pitch'] if m['pitch'] else 0
    return out

def shaped(a, fall, style):
    """Surely down after the accent, by at least so much at once, and then a little more with each mora."""
    a = copy.deepcopy(a)
    moras, k = a['moras'], a['accent']
    top = max([m['pitch'] for m in moras[:k]][1 if 1 < k else 0:])
    if not top:
        return a
    if moras[k - 1]['pitch']:
        moras[k - 1]['pitch'] = top
    for i, m in enumerate(moras[k:]):
        if m['pitch']:
            m['pitch'] = max(min(m['pitch'], top - fall - 0.08 * i), FLOOR[style])
    if k == len(moras):
        # Flat: from the second mora on one height, sinking a little.
        for i, m in enumerate(moras[1:]):
            if m['pitch']:
                m['pitch'] = top - 0.03 * i
    return a

def longer(a):
    """The last vowel long enough to be heard."""
    a = copy.deepcopy(a)
    a['moras'][-1]['vowel_length'] = max(a['moras'][-1]['vowel_length'] * 1.4, 0.15)
    return a

def whispered(a):
    """The last vowel without voice, as is usual for キ, ク, シ, ス, チ, ツ at the end."""
    a = copy.deepcopy(a)
    m = a['moras'][-1]
    if m['vowel'] in 'iu' and m['consonant'] in ('k', 's', 'sh', 't', 'ch', 'ts', 'h', 'f', 'p'):
        m['pitch'], m['vowel'] = 0, m['vowel'].upper()
    return a

def takes(phrases, style):
    """Other melodies for the same words, [(name, phrases)], the most natural one first."""
    end = ended(phrases, style)
    yield 'end', end
    if len(phrases) > 1:
        # Only where the voice goes up after an accent.
        def up(a):
            after = [m['pitch'] for m in a['moras'][a['accent']:] if m['pitch']]
            return after and not a['is_interrogative'] and max(after) > a['moras'][a['accent'] - 1]['pitch'] - 0.1
        for fall in (0.15, 0.25):
            yield f'fall {fall}', [shaped(a, fall, style) if up(a) else a for a in end]
        yield 'longer', end[:-1] + [longer(end[-1])]
        # The same from the height the voice went up to, also in a question (どうして？), but for its last mora.
        def raised(a, fall):
            if a['accent'] >= len(a['moras']):
                return a
            b = copy.deepcopy(a)
            rest = b['moras'].pop() if a['is_interrogative'] and a['accent'] < len(a['moras']) - 1 else None
            after = [m['pitch'] for m in b['moras'][a['accent']:] if m['pitch']]
            top = b['moras'][a['accent'] - 1]
            if not after or not top['pitch'] or max(after) <= top['pitch'] - 0.1:
                return a
            top['pitch'] = max(after)
            b = shaped(b, fall, style)
            b['moras'] += [rest] if rest else []
            return b
        for fall in (0.15, 0.25):
            yield f'high {fall}', [raised(a, fall) for a in end]
        yield 'whispered', [whispered(a) if a['pause_mora'] or a is end[-1] else a for a in end]
        yield 'pause longer', [longer(a) if a['pause_mora'] or a is end[-1] else a for a in end]
        return
    a = phrases[0]
    ga = ended([carried(a, style, after='ガ')], style)[0]
    # (After コノ a word that begins low begins high.)
    first, second = (ended([carried(a, style, before="コノ'/")], style)[0], ga) if a['accent'] == 1 and len(a['moras']) > 1 else (ga, end[0])
    names = ('this', 'ga') if first is not ga else ('ga', 'end')
    yield names[0], [first]
    if second is ga:
        yield 'ga', [ga]
    for fall in (0.2, 0.3, 0.4):
        yield f'{names[0]} {fall}', [shaped(first, fall, style)]
        yield f'{names[1]} {fall}', [shaped(second, fall, style)]
    for name, b in ((names[0], first), (names[1], second), (f'{names[0]} 0.3', shaped(first, 0.3, style)), (f'{names[1]} 0.3', shaped(second, 0.3, style)), (f'{names[0]} 0.4', shaped(first, 0.4, style))):
        yield f'{name} longer', [longer(b)]
    for name, b in ((names[0], first), (f'{names[0]} 0.3', shaped(first, 0.3, style))):
        yield f'{name} whispered', [whispered(b)]

def say(phrases, speed, style):
    query = post('/audio_query', text='ア', speaker=style)
    query |= dict(accent_phrases=phrases, speedScale=speed, prePhonemeLength=0.1, postPhonemeLength=0.15, outputSamplingRate=RATE, outputStereo=False)
    return level(synthesis(query, style))

def right_take(item, corrections, tried=None):
    """Its first melody that the check (melody.py) finds right: (name, sound, mp3), the name '' for what the engine says by itself, or None."""
    from melody import decode, faults
    style = VOICES[item['speaker']][0]
    phrases, speed = query_of(item, corrections)
    done = []
    for name, b in [('', phrases)] + list(takes(phrases, style)):
        if b in done:
            continue
        done.append(b)
        sound = say(b, speed, style)
        data = mp3(sound)
        wrong = faults(item['speaker'], b, speed, *decode(io.BytesIO(data)))
        if tried is not None:
            tried.append((name, wrong, sound, data))
        if not wrong:
            return name, sound, data
    return None

def record(item, corrections, melodies):
    """The recording. A melody that is not in melodies.json yet is looked for, and written there when it is not the engine's own."""
    if item['key'] in melodies:
        phrases, speed = query_of(item, corrections, melodies)
        sound = say(phrases, speed, VOICES[item['speaker']][0])
        data = mp3(sound)
    else:
        tried = []
        found = right_take(item, corrections, tried)
        if not found:
            print('no right melody:', item['level'], item['markup'], item['file'], tried[0][1])
            found = '', *tried[0][2:]
        name, sound, data = found
        if name:
            melodies[item['key']] = name
    file = os.path.join('audio', item['file'])
    os.makedirs(os.path.dirname(file), exist_ok=True)
    with open(file + '.part', 'wb') as f:
        f.write(data)
    os.replace(file + '.part', file)
    return len(sound) / RATE, len(data)

def save(path, table):
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write(json.dumps(dict(sorted(table.items())), ensure_ascii=False, indent=2) + '\n')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    texts = load('.audio/texts.json', [])
    corrections = load('content/audio/corrections.json', {})
    melodies = load('content/audio/melodies.json', {})
    have = {os.path.relpath(os.path.join(d, f), 'audio').replace('\\', '/') for d, _, fs in os.walk('audio') for f in fs}
    if '--tidy' in sys.argv:
        for f in have - {t['file'] for t in texts}:
            os.remove(os.path.join('audio', f))
            print('removed', f)
    todo = [t for t in texts if t['file'] not in have and (not args or re.fullmatch(args[0], f"{t['level']} {t['kind']}"))]
    t0, seconds, size = time.time(), 0, 0
    with ThreadPoolExecutor(int(os.environ.get('WORKERS', 3))) as e:
        for i, (s, b) in enumerate(e.map(lambda t: record(t, corrections, melodies), todo), 1):
            seconds += s
            size += b
            if i % 500 == 0 or i == len(todo):
                print(f'{i}/{len(todo)} files, {seconds:.0f} s of sound, {size / 1e6:.1f} MB, {time.time() - t0:.0f} s', flush=True)
    save('content/audio/melodies.json', melodies)
    print('done', len(todo))
