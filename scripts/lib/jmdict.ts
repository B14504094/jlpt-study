import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { RAW, existsSync, readJson } from './paths.ts'

export interface JmForm {
  common: boolean
  text: string
  tags: string[]
}

export interface JmEntry {
  id: string
  kanji: JmForm[]
  kana: (JmForm & { appliesToKanji: string[] })[]
  sense: { partOfSpeech: string[]; gloss: { text: string }[] }[]
}

/** The JMdict file in raw/jmdict, or undefined when the sources have not been downloaded. */
export function jmdictFile(): string | undefined {
  const dir = join(RAW, 'jmdict')
  const name = existsSync(dir) ? readdirSync(dir).find((f) => /^jmdict-eng-.*\.json$/.test(f)) : undefined
  return name && join(dir, name)
}

/** JMdict entries by written (kanji) form. */
export function jmdictByKanji(file: string): Map<string, JmEntry[]> {
  const map = new Map<string, JmEntry[]>()
  for (const e of readJson<{ words: JmEntry[] }>(file).words) {
    for (const k of e.kanji) {
      const list = map.get(k.text)
      if (list) list.push(e)
      else map.set(k.text, [e])
    }
  }
  return map
}

/** Readings of an entry that go with one written form. */
export function readingsFor(e: JmEntry, written: string): string[] {
  return e.kana.filter((k) => k.appliesToKanji.includes('*') || k.appliesToKanji.includes(written)).map((k) => k.text)
}
