import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import en from '../src/i18n/en.json' with { type: 'json' }

it('every text of the interface is used somewhere', () => {
  const code = ['src', 'scripts']
    .flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf-8' }).map((f) => join(dir, f)))
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => readFileSync(f, 'utf-8'))
    .join('\n')
  // Texts whose key is put together: t(`quiz.mode.${mode}`).
  const madeUp = [...new Set([...code.matchAll(/[`']([a-zA-Z.]+\.)\$\{/g)].map((m) => m[1]))]
  const unused = Object.keys(en).filter((k) => !code.includes(`'${k}'`) && !code.includes(`"${k}"`) && !madeUp.some((p) => k.startsWith(p)))
  expect(unused).toEqual([])
})
