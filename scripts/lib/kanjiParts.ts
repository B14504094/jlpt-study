/** The first split of a kanji into parts, from its KanjiVG file (see scripts/import-parts.ts). */

/** A part every Japanese font draws: one CJK Unified Ideograph (亻, 氵 and 艹 are in that block). */
export const isPlainPart = (s: string) => [...s].length === 1 && /^[一-鿿]$/u.test(s)

interface Node {
  element?: string
  part?: string
  strokes: number
  children: Node[]
}

function parse(svg: string, char: string): Node | undefined {
  const rootId = `kvg:${char.codePointAt(0)!.toString(16).padStart(5, '0')}`
  const stack: Node[] = []
  let root: Node | undefined
  for (const m of svg.matchAll(/<g\b([^>]*)>|<\/g>|<path\b[^>]*>/g)) {
    const tag = m[0]
    if (tag.startsWith('</g')) {
      stack.pop()
    } else if (tag.startsWith('<path')) {
      for (const n of stack) n.strokes++
    } else {
      const attrs = m[1]
      const id = /\bid="([^"]+)"/.exec(attrs)?.[1]
      const node: Node = {
        element: /kvg:element="([^"]+)"/.exec(attrs)?.[1],
        part: /kvg:part="([^"]+)"/.exec(attrs)?.[1],
        strokes: 0,
        children: [],
      }
      if (id === rootId) root = node
      stack.at(-1)?.children.push(node)
      stack.push(node)
    }
  }
  return root
}

/** The parts of `char` in writing order, or undefined when it does not split into two or more plain parts. */
export function partsFromSvg(svg: string, char: string): string[] | undefined {
  const root = parse(svg, char)
  if (!root) return undefined
  // Every stroke must sit in a named part (no loose strokes beside the parts).
  if (root.children.some((c) => !c.element)) return undefined
  if (root.children.reduce((n, c) => n + c.strokes, 0) !== root.strokes) return undefined
  // A part split around another (国: 囗 in two pieces around 玉) counts once.
  const parts: string[] = []
  for (const c of root.children) if (!parts.includes(c.element!) || !c.part) parts.push(c.element!)
  const unique = [...new Set(parts)]
  if (unique.length < 2 || unique.length !== parts.length) return undefined
  if (!unique.every(isPlainPart) || unique.includes(char)) return undefined
  return unique
}
