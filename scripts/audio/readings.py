"""
Checks how VOICEVOX reads every text of the site, and writes down what has to be corrected.

  python -I scripts/audio/readings.py <dicdir of UniDic> ["N5 listening"]     (see README.md here)

Reads .audio/texts.json (npm run audio:list). The engine's reading of each text is compared with our furigana; where it
differs, the words in question are given in kana. Then the accent of nouns, and of words on their own, is compared with
UniDic (NINJAL, BSD licence), so that 箸 and 橋, 雨 and 飴 sound different. The result is in the engine's own kana notation
(accent ' , phrase / , pause 、), only for the texts that need it:

  content/audio/corrections.json  text -> notation: made here, never by hand
  content/audio/accents.json      word|reading -> accent, or "engine": decided by a person where the dictionary and the
                                  engine disagree and neither can be trusted blindly
  content/audio/phrases.json      [text has, engine says, should be]: what only a person sees
  .audio/report.json              everything that was changed, and why
"""
import http.client, json, os, re, sys, threading, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import fugashi

ENGINE = os.environ.get('VOICEVOX', '127.0.0.1:50121')
# The reading does not depend on the voice.
STYLE = 10003
RUBY = re.compile(r'\{([^{}|]+)\|([^{}|]+)\}')

LOCAL = threading.local()

def post(path, **q):
    """One connection per thread, kept open: a new one for each of 20,000 texts uses up the ports of Windows."""
    for i in range(5):
        try:
            c = getattr(LOCAL, 'c', None) or http.client.HTTPConnection(ENGINE, timeout=60)
            LOCAL.c = c
            c.request('POST', f'{path}?{urllib.parse.urlencode(q)}')
            r = c.getresponse()
            body = r.read()
            if r.status == 200:
                return json.loads(body)
            raise ValueError(f'{r.status} {body[:200]} {q}')
        except (OSError, http.client.HTTPException):
            LOCAL.c = None
            time.sleep(1 + i)
    raise RuntimeError(path)

# ---------- kana ----------
kata = lambda s: ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in s)
VOWEL = {}
for row, v in (('アカサタナハマヤラワガザダバパァャヮ', 'ア'), ('イキシチニヒミリギジヂビピィ', 'イ'), ('ウクスツヌフムユルグズヅブプゥュヴ', 'ウ'), ('エケセテネヘメレゲゼデベペェ', 'エ'), ('オコソトノホモヨロヲゴゾドボポォョ', 'オ')):
    for c in row:
        VOWEL[c] = v
SMALL = 'ァィゥェォャュョヮ'

def canon(s, start=''):
    """One spelling for what sounds the same: センセイ, センセー and センセエ; オウ and オオ; ヲ and オ."""
    s = kata(s).replace('ヲ', 'オ').replace('ヅ', 'ズ').replace('ヂ', 'ジ')
    out = start
    for c in s:
        p = VOWEL.get(out[-1:], '') if out else ''
        if c == 'ー':
            out += p or 'ー'
        elif c == 'ウ' and p == 'オ':
            out += 'オ'
        elif c == 'イ' and p == 'エ':
            out += 'エ'
        else:
            out += c
    return out[len(start):]

def moras(s):
    return re.findall(r'.[ァィゥェォャュョヮ]?', s)

# ---------- a text ----------
UNSAID = re.compile(r'[〜～（）()「」『』\s　・]')

class Text:
    """The plain text with the reading of every character run: [(plain, reading or None)]."""
    def __init__(self, markup):
        self.runs = []
        last = 0
        for m in RUBY.finditer(markup):
            if m.start() > last:
                self.runs.append((markup[last:m.start()], None))
            self.runs.append((m[1], m[2]))
            last = m.end()
        if last < len(markup):
            self.runs.append((markup[last:], None))
        self.plain = ''.join(r[0] for r in self.runs)

def questions(s):
    """か。 of a real question becomes か？: the engine lets the voice rise there."""
    s = re.sub(r'((?:です|ます|でした|ました|ません|でしょう|ましょう|ませんでした)か)。', r'\1？', s)
    s = re.sub(r'((?:^|[。、？！])(?:あ、|ああ、|へえ、|はい、|ええ、)?(?:ああ|あ|へえ)?(?:そう(?:です|でした|なんです|だったんです)|なるほど、そうです)か)？', r'\1。', s)
    # 何をするの。 どこへ行くの。
    s = re.sub(r'((?:何|なに|なん|どこ|どう|いつ|誰|だれ|どれ|どの|どんな|なぜ|どうして)[^。？！]*の)。', r'\1？', s)
    return s.replace('?', '？')

def sent(text, given=None):
    """What goes to the engine; `given`: the runs written otherwise (their reading in kana, a number in figures)."""
    s = ''.join(given[i] if given and i in given else p for i, (p, r) in enumerate(text.runs))
    return questions(UNSAID.sub('', s))

def expected(text):
    """A pattern for the reading in canon form. は and へ may be particles; digits and letters are open."""
    out = ''
    for p, r in text.runs:
        if r is not None:
            out += re.escape(kata(r))
            continue
        for c in kata(UNSAID.sub('', p)):
            if c in 'ハ' and 'は' in p:
                out += '[ハワ]'
            elif c == 'ヘ' and 'へ' in p:
                out += '[ヘエ]'
            elif re.match(r'[0-9０-９A-Za-zＡ-Ｚａ-ｚ%％．.:：〇]', c):
                out += '~'
            elif re.match(r'[ァ-ヴー]', c):
                out += c
            else:
                out += '|'
    return out

def said(phrases):
    return ''.join(''.join(m['text'] for m in a['moras']) + ('|' if a['pause_mora'] else '') for a in phrases)

def fits(text, phrases):
    """Is the engine's reading ours?"""
    want = expected(text).replace('|', '')
    parts = re.split(r'~+', want)
    got = canon(said(phrases).replace('|', ''))
    def rx(p):
        alts = {canon(p.replace('[ハワ]', a).replace('[ヘエ]', b)) for a in 'ハワ' for b in 'ヘエ'} if '[' in p else {canon(p)}
        if p.count('[') > 1:
            # every particle on its own
            toks = re.findall(r'\[..\]|[^\[]+', p)
            acc = ['']
            for t in toks:
                opts = [t[1], t[2]] if t[0] == '[' else [t]
                acc = [a + canon(o, a[-1:]) for a in acc for o in opts][:4096]
            alts |= set(acc)
        # 言う is said ユー
        alts |= {a.replace('イウ', 'ユウ') for a in alts}
        return '(?:' + '|'.join(sorted(map(re.escape, alts))) + ')'
    pattern = '.+?'.join(rx(p) if p else '' for p in parts)
    return re.fullmatch(pattern, got) is not None or re.fullmatch(pattern, got.replace('イウ', 'ユウ')) is not None

# ---------- the dictionary ----------
class Dictionary:
    def __init__(self, d):
        self.t = fugashi.GenericTagger(f'-r {d}/mecabrc -d {d}')
        self.memo = {}

    def tokens(self, plain):
        pos, out = 0, []
        for w in self.t(plain):
            i = plain.find(w.surface, pos)
            if i < 0:
                return None
            pos = i + len(w.surface)
            f = w.feature
            get = lambda k: f[k] if len(f) > k and f[k] != '*' else None
            out.append(dict(a=i, b=pos, s=w.surface, pos=f[0], sub=f[1], form=get(5) or '', kana=kata(get(17) or w.surface), accent=get(23)))
        return out

    def accents(self, surface, reading):
        """The accents of a word with this reading, the usual one first."""
        key = (surface, reading)
        if key not in self.memo:
            found = []
            try:
                for path in self.t.nbestToNodeList(surface, 24):
                    if len(path) == 1:
                        f = path[0].feature
                        if len(f) > 23 and canon(kata(f[17])) == canon(kata(reading)) and f[23] not in ('*', None, ''):
                            for a in str(f[23]).split(','):
                                if a.strip().isdigit() and int(a) not in found:
                                    found.append(int(a))
            except Exception:
                pass
            self.memo[key] = found
        return self.memo[key]

DECIDED = {}
PHRASES = []
FLAT = {'が', 'を', 'は', 'に', 'へ', 'と', 'も', 'で', 'から', 'の', 'や'}

def notation(phrases):
    out = ''
    for k, a in enumerate(phrases):
        for i, m in enumerate(a['moras']):
            out += ('_' if m['vowel'] in 'AIUEO' else '') + m['text'] + ("'" if i + 1 == a['accent'] else '')
        if a['is_interrogative']:
            out += '？'
        if k + 1 < len(phrases):
            out += '、' if a['pause_mora'] else '/'
    return out

def spans(text, toks):
    """Every token with the moras it covers in our reading: (token, first, last + 1, reading), or None where a ruby is cut."""
    edges, plain, acc = {0: 0}, 0, ''
    for p, r in text.runs:
        if r is not None:
            acc += canon(kata(r), acc[-1:])
            plain += len(p)
            edges[plain] = len(moras(acc))
        else:
            for c in p:
                if not UNSAID.match(c) and re.match(r'[ぁ-ゖァ-ヴー]', c):
                    acc += canon(c, acc[-1:])
                plain += 1
                edges[plain] = len(moras(acc))
    out = []
    for t in toks:
        if t['a'] in edges and t['b'] in edges:
            out.append((t, edges[t['a']], edges[t['b']]))
        else:
            out.append((t, None, None))
    return out, len(moras(acc)), moras(acc)

def fix_accents(text, phrases, dic, note):
    """Moves the accent of a noun with simple particles, or of a word on its own, where the dictionary has another one."""
    if re.search(r'[0-9０-９A-Za-zＡ-Ｚａ-ｚ]', UNSAID.sub('', text.plain)) and any(r is None and re.search(r'[0-9０-９A-Za-zＡ-Ｚａ-ｚ]', p) for p, r in text.runs):
        return False
    toks = dic.tokens(text.plain)
    if not toks:
        return False
    sp, total, ms = spans(text, toks)
    if total != sum(len(a['moras']) for a in phrases):
        note['uneven'] = note.get('uneven', 0) + 1
        return False
    changed, at = False, 0
    begins = {s[1]: i for i, s in enumerate(sp) if s[1] is not None and s[2] is not None and s[2] > s[1]}
    for a in phrases:
        p0, n = at, len(a['moras'])
        at += n
        i = begins.get(p0)
        if i is None:
            continue
        t, f, l = sp[i]
        inside, k = [], i + 1
        while k < len(sp) and sp[k][1] is not None and sp[k][2] <= p0 + n:
            if sp[k][2] > sp[k][1]:
                inside.append(sp[k][0])
            k += 1
        covered = max([l] + [s[2] for s in sp[i + 1:k] if s[2] is not None])
        if covered != p0 + n or l > p0 + n:
            continue
        nounish = t['pos'] in ('名詞', '代名詞', '形状詞')
        # After an accented noun every particle, です and だ stay low; after a flat one only the short particles stay flat.
        flat = all(x['pos'] == '助詞' and x['s'] in FLAT for x in inside)
        drop = inside[0]['s'] if inside and inside[0]['s'] in ('です', 'まで', 'より') else ''
        noun = nounish and all(x['pos'] in ('助詞', '助動詞') for x in inside) and not any(x['s'] in ('くらい', 'ぐらい', 'ばかり', 'らしい', 'らしく', 'みたい', 'など', 'だけ', 'きり', 'ずつ', 'ながら', 'なら') for x in inside)
        alone = not inside and (t['form'].startswith(('終止形', '連体形')) or t['pos'] in ('名詞', '代名詞', '形状詞', '副詞', '連体詞', '接続詞', '感動詞'))
        if not (noun or alone):
            continue
        nm = l - f
        options = dic.accents(t['s'], ''.join(ms[f:l]))
        if not options:
            continue
        want = []
        for o in options:
            if o > nm:
                continue
            if o == 0 or (o == nm and inside and inside[0]['s'] == 'の'):
                if not flat and not drop:
                    want = []
                    break
                w = nm + 1 if drop else n
            else:
                w = o
            if w not in want:
                want.append(w)
        if want and a['accent'] not in want:
            word = f"{t['s']}|{''.join(ms[f:l])}"
            by_no = inside and inside[0]['s'] == 'の' and nm in options and a['accent'] == nm
            engines = nm if a['accent'] > nm else a['accent']
            say = DECIDED.get(word)
            if say is None and not by_no:
                # The dictionary is right about nouns in kanji. The rest is shown to a person (accents.json): the dictionary, or the engine.
                if t['pos'] not in ('名詞', '代名詞', '形状詞') or not re.search('[㐀-鿿]', t['s']):
                    note.setdefault('ask', []).append((word, 'engine', 0 if engines == nm and n > nm else engines, 'dictionary', options))
                    continue
            if say == 'engine':
                continue
            to = want[0]
            if isinstance(say, int):
                to = n if say == 0 or (say == nm and inside and inside[0]['s'] == 'の') else say
            if a['accent'] == to:
                continue
            note.setdefault('moved', []).append((t['s'], a['accent'], to, n))
            a['accent'] = to
            changed = True
    return changed

DIGIT = dict(zip('〇一二三四五六七八九', '0123456789'))

def arabic(p):
    """三十五分 → 35分: the engine knows the sound changes of counters after figures."""
    m = re.match(r'[〇一二三四五六七八九十百千]+', p)
    if not m or m.end() == len(p) and len(p) > 1 and '十' not in p:
        return None
    n = 0
    cur = 0
    for c in m[0]:
        if c in DIGIT:
            cur = cur * 10 + int(DIGIT[c])
        else:
            n += (cur or 1) * {'十': 10, '百': 100, '千': 1000}[c]
            cur = 0
    return str(n + cur) + p[m.end():]

APART = ('こがねいろ', 'こうり', 'こうし')

def smooth(text, phrases, kana):
    """せんせい in kana may come back as センセイ: said センセエ, like the word in kanji. Only inside one reading."""
    owner = []
    for i, (p, r) in enumerate(text.runs):
        raw = moras(kata(r) if r is not None else ''.join(c for c in kata(UNSAID.sub('', p)) if re.match('[ァ-ヴー]', c)))
        said_as = moras(canon(''.join(raw))) if r is not None and r not in APART else raw
        owner += [(i, x) for x in (said_as if len(said_as) == len(raw) else raw)]
    ms = [m for a in phrases for m in a['moras']]
    if len(ms) != len(owner):
        return
    for m, (i, w) in zip(ms, owner):
        if i in kana and m['text'] != w and m['text'] in 'イウ' and w in 'エオ':
            m['text'] = w
            m['vowel'] = 'e' if w == 'エ' else 'o'

def hidden(text, now, dic):
    """What fits() cannot see: は and へ said as written although they are particles, and vowels that belong to two words (お+うち)."""
    ms = moras(re.sub("[/、_'？]", '', now))
    own, out, pos = [], [], 0
    for p, r in text.runs:
        if r is not None:
            own += [(x, pos, p, False) for x in moras(kata(r))]
        else:
            for k, c in enumerate(p):
                if UNSAID.match(c):
                    continue
                if re.match('[ぁ-ゖァ-ヴー]', c):
                    if c in 'ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ' and own:
                        x = own.pop()
                        own.append((x[0] + kata(c),) + x[1:])
                    else:
                        own.append((kata(c), pos + k, p, True))
                elif re.match('[0-9０-９A-Za-z%％]', c):
                    return out
        pos += len(p)
    if len(own) != len(ms):
        return out
    toks = {t['a']: t for t in dic.tokens(text.plain) or []}
    for (w, at, p, plain), m in zip(own, ms):
        t = toks.get(at)
        if plain and w == 'ハ' and t and t['s'][0] == 'は' and (t['pos'] == '助詞') != (m == 'ワ'):
            out.append(f"は:{text.plain[max(0, at - 6):at + 4]}→{m}")
        if plain and w == 'ヘ' and t and t['s'] == 'へ' and t['pos'] == '助詞' and m != 'エ':
            out.append(f"へ:{text.plain[max(0, at - 6):at + 4]}→{m}")
        if w == 'ウ' and m == 'オ' or w == 'イ' and m == 'エ':
            if plain and (t or p == 'う'):
                out.append(f"{w}{m}:{text.plain[max(0, at - 4):at + 3]}")
    return out

NUM = ['', 'イチ', 'ニ', 'サン', 'ヨン', 'ゴ', 'ロク', 'ナナ', 'ハチ', 'キュー']
DAYS = {1: 'ツイタチ', 2: 'フツカ', 3: 'ミッカ', 4: 'ヨッカ', 5: 'イツカ', 6: 'ムイカ', 7: 'ナノカ', 8: 'ヨーカ', 9: 'ココノカ', 10: 'トーカ', 14: 'ジューヨッカ', 20: 'ハツカ', 24: 'ニジューヨッカ'}

def number(n):
    """How a number is read."""
    def below(n):
        a, b, c, d = n // 1000, n // 100 % 10, n // 10 % 10, n % 10
        return ((NUM[a] if a > 1 else '') + 'セン' if a not in (3, 8) else {3: 'サンゼン', 8: 'ハッセン'}[a]) * (a > 0) + \
            ({1: 'ヒャク', 3: 'サンビャク', 6: 'ロッピャク', 8: 'ハッピャク'}.get(b, NUM[b] + 'ヒャク')) * (b > 0) + ((NUM[c] if c > 1 else '') + 'ジュー') * (c > 0) + NUM[d]
    return (below(n // 10000) + 'マン' if n >= 10000 else '') + below(n % 10000)

def number_reading(plain):
    """Numbers, times, dates and prices that are asked by ear."""
    if m := re.fullmatch(r'(\d+)', plain):
        return number(int(m[1]))
    if m := re.fullmatch(r'(\d+)円', plain):
        return number(int(m[1])) + 'エン'
    if m := re.fullmatch(r'(\d+)月(\d+)日', plain):
        mo, d = int(m[1]), int(m[2])
        month = {4: 'シ', 7: 'シチ', 9: 'ク'}.get(mo, number(mo))
        day = DAYS.get(d) or number(d - d % 10) + {7: 'シチ', 9: 'ク'}.get(d % 10, NUM[d % 10]) + 'ニチ'
        return month + 'ガツ' + day
    if m := re.fullmatch(r'(\d+)時(?:(\d+)分)?', plain):
        h = {4: 'ヨ', 7: 'シチ', 9: 'ク'}.get(int(m[1]), number(int(m[1]))) + 'ジ'
        if not m[2]:
            return h
        n = int(m[2])
        tens = number(n - n % 10)
        last = {0: 'ジュップン', 1: 'イップン', 3: 'サンプン', 4: 'ヨンプン', 6: 'ロップン', 8: 'ハップン'}.get(n % 10, NUM[n % 10] + 'フン')
        return h + (tens[:-3] if n % 10 == 0 else tens) + last

def penalty(phrases, plain):
    p = abs(len(phrases) - len(plain))
    for a in phrases:
        first, last = a['moras'][0]['text'], a['moras'][-1]['text']
        p += 10 * (first in 'ッンー') + 10 * (last == 'ッ')
    return p

def one(item, dic_lock, dic):
    import difflib, itertools
    text = Text(item['markup'])
    note = {}
    if re.fullmatch('[ぁ-んァ-ヴ][ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]?', text.plain):
        # One kana: は is ha, を is o.
        k = canon(text.plain)
        return dict(markup=item['markup'], how='kana', was='', now=k + "'", note={})
    if 'accent' in item:
        # The chapter about melody draws it: said just like that. (A word that does not fall has its mark at the end.)
        k = moras(canon(''.join(kata(r or p) for p, r in text.runs)))
        n = item['accent'] or len(k)
        return dict(markup=item['markup'], how='accent', was='', now=''.join(k[:n]) + "'" + ''.join(k[n:]), note={})
    plain = post('/accent_phrases', text=sent(text), speaker=STYLE)
    phrases, how, used = plain, '', set()
    if not fits(text, plain):
        rubies = [i for i, (p, r) in enumerate(text.runs) if r is not None]
        # The runs the difference falls on
        want, owner = '', []
        for i, (p, r) in enumerate(text.runs):
            piece = canon(kata(r) if r is not None else ''.join(c for c in kata(UNSAID.sub('', p)) if re.match('[ァ-ヴー]', c)), want[-1:])
            want += piece
            owner += [i] * len(piece)
        got = canon(said(plain).replace('|', ''))
        off = set()
        for tag, a, b, c, d in difflib.SequenceMatcher(None, want, got, autojunk=False).get_opcodes():
            if tag != 'equal':
                off |= {owner[k] for k in (range(a, b) if b > a else range(max(0, a - 1), min(len(owner), a + 1)))}
        first = [i for i in sorted(off) if i in rubies]
        near = sorted({j for i in off for j in (i - 1, i, i + 1) if j in rubies})
        best = None
        for runs in (first, near, rubies):
            if not runs or best and best[0] < 10:
                continue
            options = []
            for i in runs:
                p, r = text.runs[i]
                o = [(i, r), (i, kata(r))]
                if arabic(p):
                    o.insert(0, (i, arabic(p)))
                options.append(o)
            combos = list(itertools.islice(itertools.product(*options), 24)) if len(runs) <= 4 else [tuple(o[k % len(o)] for o in options) for k in range(3)]
            for combo in combos:
                q = post('/accent_phrases', text=sent(text, dict(combo)), speaker=STYLE)
                if fits(text, q):
                    pen = penalty(q, plain)
                    if best is None or pen < best[0]:
                        best = (pen, q, {i for i, _ in combo}, dict(combo))
                    if pen == 0:
                        break
        if best:
            # As little as possible in kana: every word that reads right in kanji goes back to kanji.
            given = dict(best[3])
            for i in list(given):
                less = {k: v for k, v in given.items() if k != i}
                if less:
                    q = post('/accent_phrases', text=sent(text, less), speaker=STYLE)
                    if fits(text, q) and penalty(q, plain) <= best[0]:
                        given, best = less, (penalty(q, plain), q, set(less), less)
            phrases, how, used = best[1], 'kana', best[2]
            smooth(text, phrases, used)
            note['kana'] = [list(text.runs[i]) for i in sorted(used)]
            if best[0] >= 10:
                note['rough'] = 1
        else:
            how = 'unfit'
    want = number_reading(text.plain)
    if want and canon(want) != canon(said(plain).replace('|', '')):
        note['number'] = [text.plain, canon(want)]
    if how != 'unfit':
        with dic_lock:
            if fix_accents(text, phrases, dic, note):
                how += '+accent' if how else 'accent'
    now = notation(phrases)
    for part, wrong, right in PHRASES:
        if part in item['markup'] and wrong in '/' + now + '/':
            now = ('/' + now + '/').replace(wrong, right)[1:-1]
            note.setdefault('phrase', []).append(right)
            how = how or 'accent'
            if how == 'unfit' and part.startswith('×'):
                how = 'kana'
    with dic_lock:
        h = hidden(text, now, dic)
        if h:
            note['hidden'] = h
    return dict(markup=item['markup'], how=how, was=notation(plain) if how != 'accent' else '', now=now, note=note)

def load(path, empty):
    return json.load(open(path, encoding='utf8')) if os.path.exists(path) else empty

if __name__ == '__main__':
    dicdir = sys.argv[1]
    items = list({x['markup']: x for x in load('.audio/texts.json', [])}.values())
    old = {}
    if len(sys.argv) > 2:
        # ('pitch': the words of the pitch chapter, whose accent is ours.)
        items = [x for x in items if re.fullmatch(sys.argv[2], f"{x['level']} {x['kind']}") or (sys.argv[2] == 'pitch' and 'accent' in x)]
        old = load('content/audio/corrections.json', {})
    DECIDED.update(load('content/audio/accents.json', {}))
    PHRASES.extend(load('content/audio/phrases.json', []))
    lock, dic = threading.Lock(), Dictionary(dicdir)
    t0 = time.time()
    with ThreadPoolExecutor(int(os.environ.get('WORKERS', 5))) as e:
        done = list(e.map(lambda x: one(x, lock, dic), items))
    count = {}
    for r in done:
        count[r['how'] or 'right as it is'] = count.get(r['how'] or 'right as it is', 0) + 1
    print(len(done), 'texts in', round(time.time() - t0), 's', count)
    json.dump([r for r in done if r['how']], open('.audio/report.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    old.update({r['markup']: r['now'] for r in done if r['how'] not in ('', 'unfit')})
    with open('content/audio/corrections.json', 'w', encoding='utf8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for k, v in old.items()) + '\n}\n')
    # What a person has to look at: add it to accents.json or phrases.json, and run again.
    out = sys.stdout.buffer
    for r in done:
        for key in ('ask', 'hidden', 'number'):
            if key in r['note']:
                out.write(f"{key}: {r['markup'][:80]}  {r['note'][key]}\n".encode('utf8'))
        if r['how'] == 'unfit':
            out.write(f"does not read as our furigana: {r['markup'][:80]}  {r['now']}\n".encode('utf8'))
