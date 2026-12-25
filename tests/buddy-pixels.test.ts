import { describe, expect, it } from 'vitest'
import { crop, drawnPart, fit, opaque, outside, whiteAround, whiteEdge, withoutOutside, type Pixels } from '../src/buddy/pixels.ts'

/** A picture from rows of letters: `#` a dark line, `g` grey, `.` white, `n` nearly white and `d` light (as in a JPG), ` ` see-through. */
const INK: Record<string, number[]> = { '#': [20, 20, 20, 255], g: [128, 128, 128, 255], '.': [255, 255, 255, 255], n: [247, 243, 240, 255], d: [228, 226, 222, 255], ' ': [0, 0, 0, 0] }
const draw = (...rows: string[]): Pixels => ({ width: rows[0].length, height: rows.length, data: new Uint8ClampedArray(rows.flatMap((r) => [...r].flatMap((c) => INK[c]))) })
/** Which pixels can be seen: `x`, and `-` for those that are gone. */
const seen = ({ data, width, height }: Pixels) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (data[(y * width + x) * 4 + 3] ? 'x' : '-')).join(''))
const cut = (p: Pixels) => seen(withoutOutside(p, outside(p)))

describe('the size of a saved picture', () => {
  it('is at most 512, and a small picture stays as it is', () => {
    expect(fit(2048, 1024)).toEqual({ w: 512, h: 256 })
    expect(fit(300, 300)).toEqual({ w: 300, h: 300 })
    expect(fit(100, 4000)).toEqual({ w: 13, h: 512 })
    expect(fit(5000, 2)).toEqual({ w: 512, h: 1 })
  })
})

describe('the empty edges', () => {
  it('are found whether they are white, nearly white or see-through', () => {
    for (const c of ['.', 'n', ' ']) {
      const p = draw(c.repeat(6), `${c}${c}##${c}${c}`, `${c}${c}##${c}${c}`, c.repeat(6), c.repeat(6))
      expect(drawnPart(p)).toEqual({ x: 2, y: 1, w: 2, h: 2 })
      expect(seen(crop(p, drawnPart(p)!))).toEqual(['xx', 'xx'])
    }
  })
  it('keep white inside the drawing', () => {
    expect(drawnPart(draw('.......', '.#####.', '.#...#.', '.#####.', '.......'))).toEqual({ x: 1, y: 1, w: 5, h: 3 })
  })
  it('a picture with nothing on it has no drawn part', () => {
    expect(drawnPart(draw('....', 'n..n'))).toBeUndefined()
    expect(drawnPart(draw('    '))).toBeUndefined()
  })
  it('a speck in a large picture is not a drawing', () => {
    const rows = Array.from({ length: 40 }, () => '.'.repeat(40).split(''))
    rows[1][1] = '#'
    for (let y = 20; y < 30; y++) for (let x = 10; x < 25; x++) rows[y][x] = '#'
    expect(drawnPart(draw(...rows.map((r) => r.join(''))))).toEqual({ x: 10, y: 20, w: 15, h: 10 })
  })
})

describe('the white background', () => {
  it('goes, and white inside the drawing stays', () => {
    const p = draw('.........', '.........', '..#####..', '..#...#..', '..#...#..', '..#####..', '.........', '.........')
    expect(cut(p)).toEqual(['---------', '---------', '--xxxxx--', '--xxxxx--', '--xxxxx--', '--xxxxx--', '---------', '---------'])
  })
  it('goes on every side of a drawing that touches the edges', () => {
    // (Four corners that are not connected with each other.)
    const p = draw('...##...', '...##...', '...##...', '########', '########', '...##...', '...##...', '...##...')
    expect(cut(p)).toEqual(['---xx---', '---xx---', '---xx---', 'xxxxxxxx', 'xxxxxxxx', '---xx---', '---xx---', '---xx---'])
  })
  it('does not get in through a small gap in a line', () => {
    for (const gap of ['####.######', '####..#####']) {
      const p = draw('...............', '...............', `..${gap}..`, '..#.........#..', '..#.........#..', '..#.........#..', '..###########..', '...............', '...............')
      const rows = cut(p)
      expect(rows.slice(3, 6)).toEqual(Array(3).fill('--xxxxxxxxxxx--'))
    }
  })
  it('that is nearly white, or see-through in part, goes too', () => {
    expect(cut(draw('nnnnnn', 'n....n', 'n.##.n', 'n.##.n', 'n....n', '      '))).toEqual(['------', '------', '--xx--', '--xx--', '------', '------'])
  })
  it('leaves a grey edge as grey that lets the paper through, not as a light rim', () => {
    // A dark line that fades into the white over one pixel.
    const p = draw('.......', '.......', '..ggg..', '..g#g..', '..ggg..', '.......', '.......')
    const d = withoutOutside(p, outside(p)).data
    const at = (x: number, y: number) => [...d.slice((y * 7 + x) * 4, (y * 7 + x) * 4 + 4)]
    expect(at(3, 3)).toEqual([20, 20, 20, 255])
    expect(at(2, 2).slice(0, 3)).toEqual([20, 20, 20])
    expect(at(2, 2)[3]).toBeGreaterThan(110)
    expect(at(2, 2)[3]).toBeLessThan(160)
  })
  it('takes the dots along that a JPG leaves beside a line, and no white is caught between them', () => {
    const p = draw('..............', '...d.d..d.....', '..d.d....d.d..', '..############', '..############', '..d.d.dd...d..', '...d..d.......', '..............')
    expect(cut(p)).toEqual([...Array(3).fill('-'.repeat(14)), ...Array(2).fill('--' + 'x'.repeat(12)), ...Array(3).fill('-'.repeat(14))])
  })
  it('leaves a light part of the drawing without a line around it, but for its corners', () => {
    const p = draw('.........', '.........', '..ddddd..', '..ddddd..', '..ddddd..', '..ddddd..', '.........', '.........')
    expect(cut(p)).toEqual(['---------', '---------', '---xxx---', '--xxxxx--', '--xxxxx--', '---xxx---', '---------', '---------'])
  })
  it('light colours at the edge of a drawing stay as they are', () => {
    const p = draw(...Array(9).fill('.........'))
    for (let y = 2; y < 7; y++) for (let x = 2; x < 7; x++) p.data.set([255, 224, 200, 255], (y * 9 + x) * 4)
    const d = withoutOutside(p, outside(p)).data
    expect([...d.slice((2 * 9 + 2) * 4, (2 * 9 + 2) * 4 + 4)]).toEqual([255, 224, 200, 255])
  })
  it('is offered only where there is one', () => {
    const paper = draw('......', '......', '..##..', '..##..', '......', '......')
    const clear = draw('      ', '      ', '  ##  ', '  ##  ', '      ', '      ')
    const photo = draw('gggggg', 'gggggg', 'gg..gg', 'gg..gg', 'gggggg', 'gggggg')
    expect([paper, clear, photo].map(whiteEdge)).toEqual([true, false, false])
    expect(whiteAround(paper, outside(paper))).toBeCloseTo(32 / 36)
    expect(whiteAround(clear, outside(clear))).toBe(0)
    expect(whiteAround(photo, outside(photo))).toBe(0)
    expect([paper, clear, photo].map(opaque)).toEqual([true, false, true])
  })
})
