exec(open('.judge/edit10.py',encoding='utf-8').read().split("cutedit('src/lib/questions.ts',cuts=[")[0])
cutedit('scripts/judge/sets.ts',[("  return out.filter((r) => (r.data as { bad: string }).bad)\n","""  const PROBE: [string, string, string, string[], string, string?][] = [
    ['paraphrase', '母は料理が上手です。', '母は料理がうまいです。', ['母は料理が得意です。', '母は料理が嫌いです。', '母は料理をしません。'], 'a'],
    ['paraphrase', '会議は中止になりました。', '会議はなくなりました。', ['会議は長くなりました。', '会議は行われないことになりました。', '会議は明日始まります。'], 'b'],
    ['usage', '「遠慮」', '遠慮しないで、たくさん食べてください。', ['雨が遠慮して、晴れました。', '電車が駅に遠慮しました。', 'すみませんが、たばこはご遠慮ください。'], 'c'],
    ['usage', '「集める」', '弟は古い切手を集めています。', ['先生は学生を教室に集めました。', '雨が集めて、川になりました。', '朝ご飯を集めました。'], 'a'],
    ['wordFormation', '会議の参加（　）は十人です。', '者', ['物', '人数', '家'], 'b'],
    ['wordFormation', '（　）時間の会議で疲れた。', '長', ['高', '遠', '数'], 'c'],
    ['reading', '田中さんは昨日、何をしましたか。', '友達と映画を見ました。', ['夜、喫茶店でコーヒーを飲みました。', '映画館へ行きました。', '一日中家で寝ました。'], 'b', '田中さんは昨日、友達と映画館へ行って、映画を見ました。夜は家で晩ご飯を食べました。'],
    ['reading', '筆者が朝早く起きるのはなぜか。', '静かな時間に本が読めるから。', ['会社が遠いから。', '朝は子どもが泣くから。', '読書に集中できるから。'], 'c', '私は毎朝五時に起きる。家族がまだ寝ている静かな時間なら、誰にも邪魔されずに本を読むことができるからだ。会社は家のすぐ近くにある。'],
    ['cloze', 'blank 1', 'しかし', ['だから', 'でも', 'たとえば', ], 'b', '昨日は一日中雨だった。（１）、今日はとてもいい天気だ。'],
    ['cloze', 'blank 1', 'ので', ['から', 'のに', 'まで'], 'a', '朝から頭が痛かった（１）、会社を休みました。'],
    ['listening', '[quick] F：お茶、もう一杯いかがですか。', 'いいえ、もうけっこうです。', ['はい、いただきます。', 'はい、一杯でした。'], 'a'],
    ['listening', '[quick] M：ちょっと手伝ってくれる？', 'うん、いいよ。', ['うん、手伝ったね。', 'ごめん、今忙しいんだ。'], 'b'],
  ]
  for (const [type, q, a, w, bad, head] of PROBE) {
    const before = out.length
    add(type, q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
    if (head && out.length > before) out[out.length - 1].head = head
  }
  return out.filter((r) => (r.data as { bad: string }).bad)
""")])
cutedit('scripts/judge/rows.ts',[
("    const rows = allRows(set)\n","    const rows = set.startsWith('redo') ? changed() : allRows(set)\n"),
("if (process.argv[1]?.endsWith('rows.ts')) {","""/** Written questions (and ones made from them) that the ledger does not cover as they are now. */
function changed(): Row[] {
  const [checked, ledgers] = [readChecked(), readLedgers()]
  const rows = [...authored(), ...(process.argv.includes('derived') ? derived() : [])]
  const bad = new Set(storedAuthored(checked, rows.filter((r) => !DERIVED.includes(r.type))).filter((x) => ledgerProblem(x, ledgers.get(x.level)!)).map((x) => x.key))
  const ok = new Set(storedDerived(checked, rows.filter((r) => DERIVED.includes(r.type))).filter((x) => !ledgerProblem(x, ledgers.get(x.level)!)).map((x) => x.key))
  return rows.filter((r) => (DERIVED.includes(r.type) ? !ok.has(r.key) : bad.has(r.key)))
}
const DERIVED = ['cz', 'typed', 'spot', 'rewrite']

if (process.argv[1]?.endsWith('rows.ts')) {"""),
("import { allRows, controlRows } from './sets.ts'\n","import { allRows, authored, controlRows, derived } from './sets.ts'\nimport { ledgerProblem, readChecked, readLedgers, storedAuthored, storedDerived } from './stored.ts'\n"),
])
