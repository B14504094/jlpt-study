// Dictionary lookup for reviewers (JMdict, KANJIDIC2, the site's own word lists, kuromoji).
//   npx tsx scripts/review/lookup.ts 他大学 重ねる 噛 < /dev/null       words and single kanji
//   npx tsx scripts/review/lookup.ts --tok "今日は一日中雨だった。" < /dev/null   how a tokenizer reads a sentence
// Several arguments in one call are much cheaper than several calls (the dictionary loads once, ~5 s).
import { readdirSync } from 'node:fs'
import { builtVocab, jmIndex, join, KANJI, LEVELS, readJson, readingsOf, ROOT, tokenizer, toHira } from './lib.ts'

const args = process.argv.slice(2)
if (!args.length) {
  console.log('usage: lookup.ts <word|kanji>...   |   lookup.ts --tok "<sentence>"...')
  process.exit(0)
}

async function main() {
  if (args[0] === '--tok') {
    const tk = await tokenizer()
    for (const s of args.slice(1)) {
      console.log(s)
      console.log('  ' + tk.tokenize(s).map((t: any) => `${t.surface_form}${t.reading && KANJI.test(t.surface_form) ? `(${toHira(t.reading)})` : ''}[${t.pos}${t.basic_form && t.basic_form !== t.surface_form && t.basic_form !== '*' ? ':' + t.basic_form : ''}]`).join(' '))
    }
    return
  }
  const { byKanji, byKana } = jmIndex()
  const site = new Map<string, string[]>()
  for (const level of LEVELS)
    for (const v of builtVocab(level)) {
      const line = `${v.id} ${v.word}（${v.reading}） ${v.pos}${v.verbGroup ? ' group ' + v.verbGroup : ''}${v.adjType ? ' ' + v.adjType : ''} — ${v.meanings?.en ?? ''} / ${v.meanings?.zhHant ?? ''}`
      for (const k of new Set([v.word, v.reading, ...(v.alt ?? [])])) site.set(k, [...(site.get(k) ?? []), line])
    }
  let kd: any[] | undefined
  const kanjiInfo = (ch: string) => {
    if (!kd) {
      const dir = join(ROOT, 'raw', 'kanjidic2')
      kd = readJson<{ characters: any[] }>(join(dir, readdirSync(dir).find((f) => /^kanjidic2-en-.*\.json$/.test(f))!)).characters
    }
    return kd.find((c) => c.literal === ch)
  }
  for (const w of args) {
    console.log(`\n=== ${w} ===`)
    const entries = [...new Set([...(byKanji.get(w) ?? []), ...(byKana.get(w) ?? [])])]
    if (!entries.length) console.log('JMdict: no entry with this exact form')
    for (const e of entries.slice(0, 6)) {
      const forms = e.kanji.map((k) => k.text + (k.common ? '' : '°') + (k.tags.length ? `[${k.tags.join(',')}]` : '')).join('・') || '(kana only)'
      const kana = (byKanji.has(w) && e.kanji.some((k) => k.text === w) ? readingsOf(e, w) : e.kana.map((k) => k.text)).join('・')
      console.log(`JMdict: ${forms} 【${kana}】`)
      e.sense.slice(0, 5).forEach((s, i) => console.log(`   ${i + 1}. (${s.partOfSpeech.join(',')}${s.misc?.length ? '; ' + s.misc.join(',') : ''}) ${s.gloss.map((g) => g.text).slice(0, 6).join('; ')}`))
      if (e.sense.length > 5) console.log(`   … ${e.sense.length - 5} more senses`)
    }
    if (entries.length > 6) console.log(`   … ${entries.length - 6} more entries`)
    for (const line of site.get(w) ?? []) console.log(`site: ${line}`)
    if ([...w].length === 1 && KANJI.test(w)) {
      const c = kanjiInfo(w)
      if (c) {
        const g = c.readingMeaning?.groups ?? []
        const r = g.flatMap((x: any) => x.readings)
        console.log(`KANJIDIC2: strokes ${c.misc?.strokeCounts?.join('/')}  grade ${c.misc?.grade ?? '-'}  JLPT(old) ${c.misc?.jlptLevel ?? '-'}`)
        console.log(`   on: ${r.filter((x: any) => x.type === 'ja_on').map((x: any) => x.value).join('、')}`)
        console.log(`   kun: ${r.filter((x: any) => x.type === 'ja_kun').map((x: any) => x.value).join('、')}`)
        console.log(`   meanings: ${g.flatMap((x: any) => x.meanings).filter((m: any) => m.lang === 'en').map((m: any) => m.value).join('; ')}`)
      } else console.log('KANJIDIC2: not found')
    }
  }
}
main()
