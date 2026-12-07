// Kanji whose site entry has no on (or no kun) reading although KANJIDIC2 lists one.
//   npx tsx scripts/review/kanji-empty-on.ts < /dev/null
import { builtKanji, kanjidic, LEVELS } from './lib.ts'
const kd = kanjidic()
for (const level of LEVELS) {
  const ks: any[] = Object.values(builtKanji(level)).flat().filter((k: any) => k && k.char)
  const noOn = ks.filter((k) => !k.on?.length && kd.get(k.char)?.on.length)
  const noKun = ks.filter((k) => !k.kun?.length && kd.get(k.char)?.kun.length)
  console.log(`${level}: ${ks.length} kanji; empty on with KANJIDIC2 on: ${noOn.length} ${noOn.map((k) => k.char + '(' + kd.get(k.char).on.join('/') + ')').join(' ')}`)
  console.log(`   empty kun with KANJIDIC2 kun: ${noKun.length} ${noKun.slice(0, 40).map((k) => k.char).join('')}`)
}
