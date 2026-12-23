import { useCallback } from 'react'
import en from './en.json'
import zhHant from './zh-Hant.json'
import { useSettings } from '../store/settings.ts'

export type Lang = 'en' | 'zh-Hant'
export type Key = keyof typeof en
export type Vars = Record<string, string | number>

const tables: Record<Lang, Record<string, string>> = { en, 'zh-Hant': zhHant }

export function translate(lang: Lang, key: Key, vars?: Vars): string {
  const template = tables[lang]?.[key] ?? en[key] ?? key
  if (!vars) return template
  // `{n:card|cards}`: the first word when n is 1, the second otherwise.
  return template
    .replace(/\{(\w+):([^|{}]*)\|([^{}]*)\}/g, (_, name: string, one: string, other: string) => (String(vars[name]) === '1' ? one : other))
    .replace(/\{(\w+)\}/g, (_, name: string) => (name in vars ? String(vars[name]) : `{${name}}`))
}

/** Language to preselect on the first visit. */
export function detectLang(languages: readonly string[]): Lang {
  for (const raw of languages) {
    const l = raw.toLowerCase()
    if (l.startsWith('zh')) {
      // Traditional Chinese regions/scripts; Simplified-Chinese browsers get English.
      return /^zh-(tw|hk|mo|hant)/.test(l) ? 'zh-Hant' : 'en'
    }
    if (l.startsWith('en')) return 'en'
  }
  return 'en'
}

/** 4,567: for numbers that can be large. */
export const num = (n: number): string => n.toLocaleString('en-US')

export type T = (key: Key, vars?: Vars) => string

/** A label followed by its value: "Also written: …" in English, with a full-width colon in Chinese. */
export function labelled(lang: Lang, label: string): string {
  return lang === 'zh-Hant' ? `${label}：` : `${label}: `
}

/** Before the learner has chosen, the page behind the language picker follows the browser. */
const browserLang: Lang =
  typeof navigator === 'undefined' ? 'en' : detectLang(navigator.languages?.length ? navigator.languages : [navigator.language ?? 'en'])

export function useLang(): Lang {
  return useSettings((s) => s.lang) ?? browserLang
}

export function useT(): T {
  const lang = useLang()
  return useCallback((key, vars) => translate(lang, key, vars), [lang])
}
