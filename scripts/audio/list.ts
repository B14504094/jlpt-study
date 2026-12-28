/** Writes .audio/texts.json: everything the site says, with the file each recording goes to. For the Python scripts here. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { recordingFile, recordingKey } from '../../src/lib/recordings.ts'
import { allSpoken } from '../lib/spoken.ts'

const retakes = JSON.parse(readFileSync('src/data/retakes.json', 'utf8')) as Record<string, number>
// (The same sentence with its furigana cut in other places is one recording.)
const byKey = new Map(allSpoken().toReversed().map((s) => [recordingKey(s.markup, s.speaker), s]))
const texts = [...byKey].toReversed().map(([key, s]) => ({ ...s, key, file: recordingFile(s.markup, s.speaker, retakes[key]) }))
if (new Set(texts.map((t) => t.file)).size !== texts.length) throw new Error('two texts share a file')
if (!existsSync('.audio')) mkdirSync('.audio')
writeFileSync('.audio/texts.json', JSON.stringify(texts))
const count: Record<string, number> = {}
for (const t of texts) count[`${t.level} ${t.kind}`] = (count[`${t.level} ${t.kind}`] ?? 0) + 1
console.log(texts.length, 'texts', JSON.stringify(count))
