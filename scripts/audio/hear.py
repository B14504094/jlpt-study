"""
Turns recordings back into text with an offline speech recogniser (faster-whisper) and compares them with our readings.

  python -I scripts/audio/hear.py <dicdir of UniDic> [how many] [seed] ["N5 word"]     (see README.md here)

Writes .audio/heard.json, the least alike first. A recogniser guesses too, above all with single words: what differs has to
be looked at (and compared with corrections.json), it is not always the recording that is wrong.
"""
import json, os, random, re, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import av
import numpy as np
from faster_whisper import WhisperModel
from readings import Dictionary, Text, canon, kata, load, number_reading

def sound(file):
    """What the recogniser wants: 16 kHz, mono."""
    to = av.AudioResampler(format='s16', layout='mono', rate=16000)
    with av.open(file) as c:
        parts = [r.to_ndarray().ravel() for f in c.decode(audio=0) for r in to.resample(f)]
    return np.concatenate(parts + [r.to_ndarray().ravel() for r in to.resample(None)]).astype(np.float32) / 32768

def distance(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a):
        p, d[0] = d[0], i + 1
        for j, y in enumerate(b):
            p, d[j + 1] = d[j + 1], min(d[j + 1] + 1, d[j] + 1, p + (x != y))
    return d[-1]

if __name__ == '__main__':
    dic = Dictionary(sys.argv[1])
    many = int(sys.argv[2]) if len(sys.argv) > 2 else 200
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    only = sys.argv[4] if len(sys.argv) > 4 else '.*'
    texts = [t for t in load('.audio/texts.json', []) if os.path.exists('audio/' + t['file']) and re.fullmatch(only, f"{t['level']} {t['kind']}")]
    # As many of every level, kind and voice.
    random.seed(seed)
    random.shuffle(texts)
    groups = {}
    for t in texts:
        groups.setdefault((t['level'], t['kind'], t['speaker']), []).append(t)
    chosen = []
    while len(chosen) < many and any(groups.values()):
        chosen += [g.pop() for g in groups.values() if g]
    chosen = chosen[:many]
    model = WhisperModel(os.environ.get('WHISPER', 'small'), device='cpu', compute_type='int8', cpu_threads=3, num_workers=4)

    def ours(t):
        x = Text(t['markup'])
        n = number_reading(x.plain)
        return canon(n) if n else canon(''.join(kata(r) if r else ''.join(re.findall('[ァ-ヴー]', kata(p))) for p, r in x.runs))

    def read(s):
        s = re.sub(r'[^ぁ-ゖァ-ヴー一-鿿々0-9]', '', s)
        return canon(''.join(kata(w['kana']) for w in dic.tokens(s) or []))

    def hear(t):
        parts, _ = model.transcribe(sound('audio/' + t['file']), language='ja', beam_size=3, temperature=0, condition_on_previous_text=False, without_timestamps=True)
        return ''.join(p.text for p in parts)

    t0 = time.time()
    with ThreadPoolExecutor(4) as e:
        heard = list(e.map(hear, chosen))
    rows = []
    for t, h in zip(chosen, heard):
        want, got = ours(t), read(h)
        # ワ for the particle は, エ for へ, オ for を: the recogniser writes them as we do.
        rows.append(dict(level=t['level'], kind=t['kind'], speaker=t['speaker'], markup=t['markup'], file=t['file'], heard=h, want=want, got=got, wrong=distance(want, got), of=len(want)))
    rows.sort(key=lambda r: -r['wrong'] / max(1, r['of']))
    json.dump(rows, open('.audio/heard.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    same = sum(r['wrong'] == 0 for r in rows)
    near = sum(r['wrong'] / max(1, r['of']) <= 0.1 for r in rows)
    print(f"{len(rows)} files in {time.time() - t0:.0f} s: {same} exactly the same, {near} at most a tenth different, {100 * sum(r['wrong'] for r in rows) / sum(r['of'] for r in rows):.1f} % of the sounds differ")
