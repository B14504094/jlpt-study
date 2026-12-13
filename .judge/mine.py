src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('scripts/judge/apply.ts',
 ("      const all = keep(r.data as string[], L, 99).filter((o) => !neverInContext(byId.get(o)!))\n",
  "      const all = keep(r.data as string[], L, 99).filter((o) => !neverInContext(byId.get(o)!) && !mine[r.key]?.includes(byId.get(o)!.word))\n"),
 ("const L = 'abcdefghij'\n", "/** Options struck out by hand while reading samples of what the judges passed (.judge/mine.json). */\nconst mine = readJson<Record<string, string[]>>('.judge/mine.json', {})\n\nconst L = 'abcdefghij'\n"),
 ("ledgerProblem, readChecked,", "ledgerProblem, readChecked, readJson,"))
import json
R=json.load(open('.judge/third1/rows.json',encoding='utf-8'))
m={r['key']:['比較的','今更'] for r in R if '結果は（　）ついてくる' in r['line']}
m|={r['key']:['自覚'] for r in R if 'デモ隊が国会に' in r['line']}
m|={r['key']:['前例'] for r in R if '日本画の（' in r['line']}
m|={r['key']:['もはや'] for r in R if '朝晩の冷え込みが（' in r['line']}
m|={r['key']:['驚き'] for r in R if '事故は運転手の（' in r['line']}
m|={r['key']:['類似'] for r in R if '服装の（　）を紹介' in r['line']}
json.dump(m,open('.judge/mine.json','w',encoding='utf-8'),ensure_ascii=False,indent=1); print(m)
