/** Topic pages per reader (src/lib/topicReader.ts): what a reader of Chinese could answer without Japanese is not asked. */
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { lessonData } from '../scripts/vite-lesson-data.ts'
import { LEVELS, TOPICS, type Manifest, type TopicFile } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { quizQuestion, quizRefs } from '../src/lib/topicDrill.ts'
import { notAsked, topicFor } from '../src/lib/topicReader.ts'
import { dataFile } from './helpers.ts'

const files = TOPICS.map((t) => dataFile<TopicFile>(`topics/${t}.json`))
const synonyms = files.find((f) => f.id === 'near-synonyms')!
const sections = (f: TopicFile) => f.levels.flatMap((l) => l.sections.map((s) => s.id))

describe('a topic for each reader', () => {
  it('has the look-alike kanji for the others and their Japanese readings for a reader of Chinese', () => {
    expect(sections(topicFor(synonyms, 'other'))).toContain('lookalike-kanji')
    expect(sections(topicFor(synonyms, 'other'))).not.toContain('kanji-two-readings')
    expect(sections(topicFor(synonyms, 'chinese'))).toContain('kanji-two-readings')
    expect(sections(topicFor(synonyms, 'chinese'))).not.toContain('lookalike-kanji')
  })

  it('asks a reader of Chinese no question marked as free, and everybody else all of them', () => {
    const free = files.flatMap((f) => quizRefs(f)).filter((r) => r.quiz.free)
    expect(free.length).toBeGreaterThan(20)
    const asked = (reader: 'chinese' | 'other') => new Set(files.flatMap((f) => quizRefs(topicFor(f, reader)).map((r) => r.quiz.id)))
    const [chinese, other] = [asked('chinese'), asked('other')]
    for (const r of free) {
      expect(chinese.has(r.quiz.id), r.quiz.id).toBe(false)
      if (r.section.for !== 'chinese') expect(other.has(r.quiz.id), r.quiz.id).toBe(true)
    }
  })

  it('keeps at least 8 questions at every level for both', () => {
    for (const f of files) for (const reader of ['chinese', 'other'] as const) for (const l of topicFor(f, reader).levels) expect(l.sections.reduce((n, s) => n + s.quiz.length, 0), `${f.id} ${l.level} ${reader}`).toBeGreaterThanOrEqual(8)
  })

  it('lists what is not asked in the manifest, so that a saved card of it is not due', () => {
    const manifest = dataFile<Manifest>('manifest.json')
    for (const level of LEVELS)
      for (const reader of ['chinese', 'other'] as const) {
        const want = files.flatMap((f) => f.levels.filter((l) => l.level === level).flatMap((l) => notAsked(l.sections, reader)))
        expect([...manifest.levels.find((l) => l.level === level)!.notAsked[reader]].sort(), `${level} ${reader}`).toEqual(want.sort())
      }
  })

  it('shows no furigana over the part whose reading is asked', () => {
    const refs = files.flatMap((f) => quizRefs(f)).filter((r) => r.quiz.read)
    expect(refs.length).toBeGreaterThan(5)
    for (const r of refs) {
      const q = quizQuestion(r, mulberry32(1))
      const mark = q.prompt?.t === 'ja' ? q.prompt.mark : undefined
      expect(mark?.mode, r.quiz.id).toBe('nofuri')
      expect(stripFurigana(r.quiz.ja!).slice(mark!.start, mark!.end), r.quiz.id).toBe(r.quiz.read)
    }
  })

  it('leaves sections for one reader out of Search: a result would lead to a part that is not on the page', () => {
    const load = lessonData(fileURLToPath(new URL('..', import.meta.url))).load as (this: unknown, id: string) => string
    const code = load.call({ addWatchFile() {} }, '\0virtual:lesson-data/search/n5')
    for (const f of files) for (const l of f.levels) if (l.level === 'N5') for (const s of l.sections) if (s.for) expect(code, s.id).not.toContain(s.id)
  })
})
