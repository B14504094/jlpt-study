"""
Makes the recordings that are missing: one small MP3 for each text of .audio/texts.json (npm run audio:list) that has no
file under audio/ yet. It can be stopped and run again at any time.

  python -I scripts/audio/record.py ["N[54] listening"] [--tidy]     (see README.md here)

--tidy also removes the files of texts that are gone.
"""
import http.client, json, os, re, sys, time, urllib.parse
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

def query_of(item, corrections, plain=False):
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
    return phrases, pace / own

def say(phrases, speed, style):
    query = post('/audio_query', text='ア', speaker=style)
    query |= dict(accent_phrases=phrases, speedScale=speed, prePhonemeLength=0.1, postPhonemeLength=0.15, outputSamplingRate=RATE, outputStereo=False)
    return level(synthesis(query, style))

def record(item, corrections):
    phrases, speed = query_of(item, corrections)
    sound = say(phrases, speed, VOICES[item['speaker']][0])
    file = os.path.join('audio', item['file'])
    os.makedirs(os.path.dirname(file), exist_ok=True)
    data = mp3(sound)
    with open(file + '.part', 'wb') as f:
        f.write(data)
    os.replace(file + '.part', file)
    return len(sound) / RATE, len(data)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    texts = load('.audio/texts.json', [])
    corrections = load('content/audio/corrections.json', {})
    have = {os.path.relpath(os.path.join(d, f), 'audio').replace('\\', '/') for d, _, fs in os.walk('audio') for f in fs}
    if '--tidy' in sys.argv:
        for f in have - {t['file'] for t in texts}:
            os.remove(os.path.join('audio', f))
            print('removed', f)
    todo = [t for t in texts if t['file'] not in have and (not args or re.fullmatch(args[0], f"{t['level']} {t['kind']}"))]
    t0, seconds, size = time.time(), 0, 0
    with ThreadPoolExecutor(int(os.environ.get('WORKERS', 3))) as e:
        for i, (s, b) in enumerate(e.map(lambda t: record(t, corrections), todo), 1):
            seconds += s
            size += b
            if i % 500 == 0 or i == len(todo):
                print(f'{i}/{len(todo)} files, {seconds:.0f} s of sound, {size / 1e6:.1f} MB, {time.time() - t0:.0f} s', flush=True)
    print('done', len(todo))
