import sys
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
edit('scripts/judge/sets.ts',[
("const both = (o: string | Localized)","/** A lesson's matching game as text: every word with its meaning. */\nexport const matchText = (mine: readonly VocabItem[]) => mine.map((v, i) => `${i + 1}=${v.word} ${gloss(v)}`).join(' ｜ ')\nconst both = (o: string | Localized)"),
("type: 'match', level: l, q: 'match', a: '', w: mine.map((v) => v.id), line: mine.map((v, i) => `${i + 1}=${v.word} ${gloss(v)}`).join(' ｜ ')","type: 'match', level: l, q: matchText(mine), a: '', w: [], line: matchText(mine)"),
("            w: also,\n","            w: also,\n") if False else ("export { files, byId, P, both, opts, opts2, gloss, readingOf }","export { files, byId, P, both, opts, opts2, gloss, readingOf, shown }"),
])
