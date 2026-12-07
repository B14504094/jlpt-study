/**
 * In-page measurements for the UI audit. `measureInPage` runs inside the browser
 * (page.evaluate), so it must be self-contained: no imports, no outer variables.
 */

export interface MeasureArg {
  /** Configured viewport width in CSS px. */
  W: number
  uiLang: 'en' | 'zh-Hant'
}

export interface Group {
  sig: string
  count: number
  examples: Record<string, unknown>[]
}

export interface Measure {
  url: string
  htmlLang: string | null
  dark: boolean
  bodyBg: string
  title: string
  fontsStatus: string
  spinner: boolean
  notFound: boolean
  pageHeight: number
  innerWidth: number
  clientWidth: number
  scrollWidth: number
  overflowX: boolean
  overflowEls: Record<string, unknown>[]
  hScrollers: Record<string, unknown>[]
  clipped: Group[]
  truncated: Group[]
  spill: Group[]
  smallTargets: Group[]
  targetCount: number
  jaNoLang: Group[]
  hanWrongLang: Group[]
  zhUnderJa: Group[]
  latinCandidates: { text: string; lang: string | null; where: string; n: number }[]
  imagesNoAlt: string[]
  noName: Record<string, unknown>[]
  dupIds: string[]
  badValues: string[]
  dottedTokens: string[]
  links: string[]
  textLength: number
}

export function measureInPage(arg: MeasureArg): Measure {
  const { W, uiLang } = arg
  const root = document.documentElement
  const body = document.body

  const visible = (el: Element): boolean => {
    const anyEl = el as unknown as { checkVisibility?: (o: object) => boolean }
    if (anyEl.checkVisibility && !anyEl.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true })) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const short = (s: string, n = 70): string => {
    const x = s.replace(/\s+/g, ' ').trim()
    return x.length > n ? x.slice(0, n) + '…' : x
  }
  const classOf = (el: Element): string => (el.getAttribute('class') ?? '').trim()
  const where = (el: Element): string => {
    const parts: string[] = []
    let cur: Element | null = el
    for (let i = 0; cur && cur !== body && i < 5; i++, cur = cur.parentElement) {
      let s = cur.tagName.toLowerCase()
      const tid = cur.getAttribute('data-testid')
      const role = cur.getAttribute('role')
      if (cur.id) s += '#' + cur.id
      if (tid) s += `[data-testid="${tid}"]`
      if (role) s += `[role=${role}]`
      parts.unshift(s)
      if (tid || cur.id) break
    }
    return parts.join(' > ')
  }
  const ownText = (el: Element): string => {
    let s = ''
    for (const n of el.childNodes) if (n.nodeType === 3) s += n.nodeValue ?? ''
    return s.trim()
  }
  const groups = (cap = 40) => {
    const map = new Map<string, Group>()
    return {
      add(sig: string, example: Record<string, unknown>) {
        let g = map.get(sig)
        if (!g) {
          if (map.size >= cap) return
          g = { sig, count: 0, examples: [] }
          map.set(sig, g)
        }
        g.count++
        if (g.examples.length < 3) g.examples.push(example)
      },
      list: () => [...map.values()],
    }
  }

  const all = [...body.querySelectorAll('*')].filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName))
  const styles = new Map<Element, CSSStyleDeclaration>()
  const cs = (el: Element): CSSStyleDeclaration => {
    let s = styles.get(el)
    if (!s) {
      s = getComputedStyle(el)
      styles.set(el, s)
    }
    return s
  }
  const vis = new Map<Element, boolean>()
  const isVis = (el: Element): boolean => {
    let v = vis.get(el)
    if (v === undefined) {
      v = visible(el)
      vis.set(el, v)
    }
    return v
  }

  // ---------- horizontal overflow ----------
  const scrollWidth = root.scrollWidth
  const overflowX = scrollWidth > W + 1 || body.scrollWidth > W + 1
  const overflowEls: Record<string, unknown>[] = []
  const hScrollers: Record<string, unknown>[] = []
  const contained = (el: Element): boolean => {
    for (let p = el.parentElement; p && p !== body; p = p.parentElement) {
      const ox = cs(p).overflowX
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true
    }
    return false
  }
  const offenders = new Set<Element>()
  for (const el of all) {
    if (!isVis(el)) continue
    const s = cs(el)
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      if (hScrollers.length < 12)
        hScrollers.push({ where: where(el), cls: classOf(el).slice(0, 90), clientWidth: el.clientWidth, scrollWidth: el.scrollWidth, text: short(el.textContent ?? '', 50) })
    }
    const r = el.getBoundingClientRect()
    const left = r.left + window.scrollX
    const right = r.right + window.scrollX
    if ((right > W + 1 || left < -1) && s.position !== 'fixed') {
      if (contained(el)) continue
      if (el.parentElement && offenders.has(el.parentElement)) {
        offenders.add(el)
        continue
      }
      offenders.add(el)
      if (overflowEls.length < 12)
        overflowEls.push({ where: where(el), cls: classOf(el).slice(0, 90), left: Math.round(left), right: Math.round(right), width: Math.round(r.width), text: short(el.textContent ?? '', 50) })
    }
  }

  // ---------- clipped / truncated / spilling text ----------
  const clipped = groups()
  const truncated = groups()
  const spill = groups()
  const INTERACTIVE = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=radio], [role=switch], [role=checkbox], [role=link]'
  for (const el of all) {
    if (!isVis(el)) continue
    if (el instanceof SVGElement) continue
    const s = cs(el)
    if (s.display === 'inline' || s.display === 'contents' || s.display.startsWith('table-row') || s.display === 'ruby' || s.display === 'ruby-text') continue
    const text = (el.textContent ?? '').trim()
    if (!text) continue
    const dx = el.scrollWidth - el.clientWidth
    const dy = el.scrollHeight - el.clientHeight
    if (el.clientWidth === 0 || el.clientHeight === 0) continue
    const ox = s.overflowX
    const oy = s.overflowY
    const hiddenX = ox === 'hidden' || ox === 'clip'
    const hiddenY = oy === 'hidden' || oy === 'clip'
    const interactive = el.matches(INTERACTIVE)
    const info = { where: where(el), cls: classOf(el).slice(0, 90), text: short(text, 50), client: `${el.clientWidth}x${el.clientHeight}`, scroll: `${el.scrollWidth}x${el.scrollHeight}` }
    if (hiddenX && dx > 1) {
      if (s.textOverflow === 'ellipsis') truncated.add(`${el.tagName.toLowerCase()}.${classOf(el).slice(0, 60)}`, info)
      else clipped.add(`x:${el.tagName.toLowerCase()}.${classOf(el).slice(0, 60)}`, info)
    }
    if (hiddenY && dy > 2 && !(ox === 'auto' || ox === 'scroll')) {
      clipped.add(`y:${el.tagName.toLowerCase()}.${classOf(el).slice(0, 60)}`, info)
    }
    if (ox === 'visible' && oy === 'visible' && (dx > 2 || dy > 2)) {
      const boxy = interactive || /\b(rounded|border|bg-|h-\d|w-\d|min-h|max-w)/.test(classOf(el)) || ['TD', 'TH', 'LI'].includes(el.tagName)
      if (boxy && (ownText(el) || interactive)) spill.add(`${el.tagName.toLowerCase()}.${classOf(el).slice(0, 60)}`, { ...info, dx, dy })
    }
  }

  // ---------- tap targets ----------
  const smallTargets = groups(60)
  let targetCount = 0
  const targets = [...body.querySelectorAll(INTERACTIVE)]
  for (const el of targets) {
    if (!isVis(el)) continue
    const s = cs(el)
    // Inline links inside running text are exempt.
    if (el.tagName === 'A' && s.display === 'inline') {
      const block = el.closest('p, li, dd, td, div')
      const rest = (block?.textContent ?? '').replace(el.textContent ?? '', '').trim()
      if (rest.length > 8) continue
    }
    targetCount++
    const r = el.getBoundingClientRect()
    if (r.width >= 43.5 && r.height >= 43.5) continue
    const label = el.closest('label')
    const name = el.getAttribute('aria-label') ?? ''
    smallTargets.add(`${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''}.${classOf(el).slice(0, 70)}`, {
      where: where(el),
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      text: short(el.textContent ?? '', 30),
      aria: name || undefined,
      testid: el.getAttribute('data-testid') ?? undefined,
      disabled: (el as HTMLButtonElement).disabled || undefined,
      inLabel: label ? `${Math.round(label.getBoundingClientRect().width)}x${Math.round(label.getBoundingClientRect().height)}` : undefined,
    })
  }

  // ---------- language of text ----------
  const KANA = /[ぁ-ゖァ-ヺ]/
  const HAN = /[㐀-鿿]/
  const ZH_ONLY = /[們這麼嗎呢吧啊您你妳沒還裡哪說]/
  const jaNoLang = groups(40)
  const hanWrongLang = groups(40)
  const zhUnderJa = groups(40)
  const latin = new Map<string, { text: string; lang: string | null; where: string; n: number }>()
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
  let textLength = 0
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const raw = n.nodeValue ?? ''
    const text = raw.trim()
    if (!text) continue
    const parent = n.parentElement
    if (!parent || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)) continue
    if (!isVis(parent)) continue
    textLength += text.length
    const lang = parent.closest('[lang]')?.getAttribute('lang') ?? null
    const hasKana = KANA.test(text)
    const hasHan = HAN.test(text)
    if (hasKana && lang !== 'ja') jaNoLang.add(`${lang}|${short(text, 40)}`, { text: short(text, 60), lang, where: where(parent), cls: classOf(parent).slice(0, 60) })
    if (!hasKana && hasHan && lang !== 'ja' && lang !== 'zh-Hant') hanWrongLang.add(`${lang}|${short(text, 40)}`, { text: short(text, 60), lang, where: where(parent), cls: classOf(parent).slice(0, 60) })
    if (lang === 'ja' && !hasKana && ZH_ONLY.test(text)) zhUnderJa.add(short(text, 40), { text: short(text, 60), where: where(parent) })
    if (lang !== 'ja' && /[A-Za-z]{2,}/.test(text) && !(uiLang === 'en' && lang === 'en')) {
      const key = `${lang}|${short(text, 80)}`
      const prev = latin.get(key)
      if (prev) prev.n++
      else if (latin.size < 150) latin.set(key, { text: short(text, 120), lang, where: where(parent), n: 1 })
    }
  }

  // ---------- names ----------
  const imagesNoAlt = [...body.querySelectorAll('img:not([alt])')].filter(isVis).map(where).slice(0, 20)
  const noName: Record<string, unknown>[] = []
  const nameOf = (el: Element): string => {
    const aria = el.getAttribute('aria-label')
    if (aria?.trim()) return aria.trim()
    const by = el.getAttribute('aria-labelledby')
    if (by) {
      const t = by
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim()
      if (t) return t
    }
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
      if (el.id) {
        const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
        if (l?.textContent?.trim()) return l.textContent.trim()
      }
      const wrap = el.closest('label')
      if (wrap?.textContent?.trim()) return wrap.textContent.trim()
      return el.getAttribute('title')?.trim() ?? ''
    }
    const text = (el.textContent ?? '').trim()
    if (text) return text
    const img = el.querySelector('img[alt], svg[aria-label]')
    if (img) return (img.getAttribute('alt') ?? img.getAttribute('aria-label') ?? '').trim()
    return el.getAttribute('title')?.trim() ?? ''
  }
  for (const el of targets) {
    if (!isVis(el)) continue
    if (!nameOf(el) && noName.length < 20) noName.push({ where: where(el), cls: classOf(el).slice(0, 80), html: el.outerHTML.slice(0, 160) })
  }
  const idCount = new Map<string, number>()
  for (const el of body.querySelectorAll('[id]')) idCount.set(el.id, (idCount.get(el.id) ?? 0) + 1)
  const dupIds = [...idCount].filter(([, n]) => n > 1).map(([id, n]) => `${id}×${n}`).slice(0, 20)

  // ---------- raw values in the visible text ----------
  const bodyText = body.innerText
  const badValues: string[] = []
  const BAD = /\bundefined\b|\bNaN\b|\[object Object\]|\{\{|\}\}|\{[A-Za-z_]\w*\}|\bnull\b|\bInfinity\b/g
  for (let m = BAD.exec(bodyText); m && badValues.length < 15; m = BAD.exec(bodyText)) {
    badValues.push(bodyText.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\s+/g, ' '))
  }
  const dottedTokens = [...new Set(bodyText.match(/[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z0-9-]+)+/g) ?? [])].slice(0, 200)

  const links = [...new Set([...body.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? ''))]

  return {
    url: location.href,
    htmlLang: root.getAttribute('lang'),
    dark: root.classList.contains('dark'),
    bodyBg: getComputedStyle(body).backgroundColor,
    title: document.title,
    fontsStatus: document.fonts.status,
    spinner: !!document.querySelector('.animate-spin'),
    notFound: false,
    pageHeight: Math.max(root.scrollHeight, body.scrollHeight),
    innerWidth: window.innerWidth,
    clientWidth: root.clientWidth,
    scrollWidth,
    overflowX,
    overflowEls,
    hScrollers,
    clipped: clipped.list(),
    truncated: truncated.list(),
    spill: spill.list(),
    smallTargets: smallTargets.list(),
    targetCount,
    jaNoLang: jaNoLang.list(),
    hanWrongLang: hanWrongLang.list(),
    zhUnderJa: zhUnderJa.list(),
    latinCandidates: [...latin.values()],
    imagesNoAlt,
    noName,
    dupIds,
    badValues,
    dottedTokens,
    links,
    textLength,
  }
}
