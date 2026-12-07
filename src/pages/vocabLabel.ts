import { vocabLessonName } from '../data/index.ts'
import type { Level } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'

/**
 * How a vocabulary lesson is called: by its name when it has one (N5's greetings, stored as the
 * level's last lesson number but studied first), otherwise by its number.
 */
export function useVocabLessonLabel() {
  const t = useT()
  const lang = useLang()
  const nameOf = (level: Level, n: number) => {
    const name = vocabLessonName(level, n)
    return name && (lang === 'en' ? name.en : name.zhHant)
  }
  return {
    /** The level's lesson list: "Lesson 3" or "Greetings". */
    short: (level: Level, n: number) => nameOf(level, n) ?? t('common.lesson', { n }),
    /** A step of the study path: "Vocabulary 3" or "Vocabulary · Greetings". */
    step: (level: Level, n: number) => {
      const name = nameOf(level, n)
      return name ? t('path.vocabNamed', { name }) : t('path.vocab', { n })
    },
    /** The lesson and practice pages: "N5 vocabulary · Lesson 3" or "N5 vocabulary · Greetings". */
    title: (level: Level, n: number) => {
      const name = nameOf(level, n)
      return name ? t('lesson.vocabNamedTitle', { level, name }) : t('lesson.vocabTitle', { level, n })
    },
  }
}
