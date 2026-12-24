/**
 * The names of the level files, `assets/n4/vocab-1-19-1k3dt0qz.json`, and what an older version of the site called them.
 *
 * After an update the files have new names, and a learner who saved a level has the old ones. They stay, and are used,
 * until the new ones are saved. Before there were packs each lesson was a script: `assets/n4/vocab-3-Bx7dQ_aZ.js`.
 */

export interface DataFile {
  /** `n4` */
  code: string
  /** `vocab`, `vocab-options`, `search` … */
  name: string
  /** The lessons in it; none when the file is not made of lessons. */
  lessons?: readonly [first: number, last: number]
}

const PACK = /\/(n[1-5])\/([a-z-]+)-(\d+)-(\d+)-[0-9a-z]{8}\.json$/
const LESSON = /\/(n[1-5])\/((?:vocab|grammar|kanji|strokes)(?:-options)?)-(\d+)-[\w-]{8}\.js$/
const OTHER = /\/(n[1-5])\/([a-z-]+)-[\w-]{8}\.js$/

/** What a level file has in it, from its address; undefined for any other file. */
export function dataFile(url: string): DataFile | undefined {
  const pack = PACK.exec(url)
  if (pack) return { code: pack[1], name: pack[2], lessons: [Number(pack[3]), Number(pack[4])] }
  const one = LESSON.exec(url)
  if (one) return { code: one[1], name: one[2], lessons: [Number(one[3]), Number(one[3])] }
  const other = OTHER.exec(url)
  return other ? { code: other[1], name: other[2] } : undefined
}

/**
 * Which of these files have the same in them as `want`: for lessons a file for each one, otherwise the one file.
 * Undefined when something is missing.
 */
export function copiesOf(want: DataFile, urls: readonly string[]): Map<number, string> | undefined {
  const at = new Map<number, string>()
  // (The last one saved is the newest.)
  for (const url of urls) {
    const f = dataFile(url)
    if (!f || f.code !== want.code || f.name !== want.name || !f.lessons !== !want.lessons) continue
    for (let n = f.lessons?.[0] ?? 0; n <= (f.lessons?.[1] ?? 0); n++) at.set(n, url)
  }
  const [first, last] = want.lessons ?? [0, 0]
  for (const n of at.keys()) if (n < first || n > last) at.delete(n)
  return at.size === last - first + 1 ? at : undefined
}
