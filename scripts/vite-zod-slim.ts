/**
 * Zod can write its schemas as JSON Schema, and every schema carries the code for it. The app only checks data (saved
 * progress, imports), so the build leaves that code out: the first visit is about 20 kB smaller.
 */
import { readFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

const UNUSED = /[\\/]zod[\\/]v4[\\/]core[\\/](json-schema-processors|to-json-schema)\.js$/

export function zodSlim(): Plugin {
  return {
    name: 'zod-slim',
    apply: 'build',
    enforce: 'pre',
    async load(id) {
      const file = id.split('?')[0]
      if (!UNUSED.test(file)) return null
      const code = await readFile(file, 'utf8')
      const names = [...code.matchAll(/^export (?:const|function|class) (\w+)/gm)].map((m) => m[1])
      const renamed = [...code.matchAll(/^export \{ \w+ as (\w+) \}/gm)].map((m) => m[1])
      if (names.length < 5) this.error(`zod-slim: ${file} does not look as expected`)
      // Making a schema only asks for the functions; none of them is ever called.
      return `const none = () => none\nexport { ${[...names, ...renamed].map((n) => `none as ${n}`).join(', ')} }\n`
    },
  }
}
