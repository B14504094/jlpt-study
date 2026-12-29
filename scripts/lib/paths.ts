import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEVELS, type Level } from '../../src/data/schema.ts'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const RAW = join(ROOT, 'raw')
export const CONTENT = join(ROOT, 'content')
export const DATA = join(ROOT, 'src', 'data')

export function lower(level: Level): string {
  return level.toLowerCase()
}

export function parseLevel(arg: string | undefined): Level {
  const up = (arg ?? '').toUpperCase()
  if (!(LEVELS as readonly string[]).includes(up)) {
    console.error(`Expected a level (n5, n4, n3, n2, n1), got "${arg ?? ''}"`)
    process.exit(1)
  }
  return up as Level
}

export function readJson<T = unknown>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T
}

export function writeJson(file: string, value: unknown, pretty = true): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(value, null, pretty ? 2 : 0) + '\n', 'utf8')
}

export function listJson(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => join(dir, f))
}

export { existsSync }

/** Every JSON file in a folder and the folders inside it. */
export function allJson(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => join(dir, f))
}
