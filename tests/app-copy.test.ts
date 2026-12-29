/** Is the app itself on this device (lib/appCopy.ts)? The first visit used to call levels saved that did not open offline. */
import { describe, expect, it } from 'vitest'
import { CLAIM, appSaved, claimWorker, type Registrationish, type Workerish } from '../src/lib/appCopy.ts'

class FakeWorker extends EventTarget implements Workerish {
  state: string
  got: unknown[] = []
  onMessage?: () => void
  constructor(state: string) {
    super()
    this.state = state
  }
  postMessage(m: unknown) {
    this.got.push(m)
    this.onMessage?.()
  }
  become(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}
class FakeContainer extends EventTarget {
  controller: unknown = null
  takeOver(w: unknown) {
    this.controller = w
    this.dispatchEvent(new Event('controllerchange'))
  }
}
const reg = (r: Partial<Registrationish>): Registrationish => ({ installing: null, waiting: null, active: null, ...r })
/** What has come of it by now. */
const now = <T,>(p: Promise<T>) => Promise.race([p, new Promise<'waiting'>((ok) => setTimeout(() => ok('waiting'), 5))])

describe('the app is saved', () => {
  it('at once when the page is served from the copy', async () => {
    const sw = new FakeContainer()
    sw.controller = {}
    expect(await appSaved(sw, undefined)).toBe(true)
  })

  it('on the first visit only when the worker has everything and serves the page', async () => {
    const [sw, w] = [new FakeContainer(), new FakeWorker('installing')]
    const saved = appSaved(sw, reg({ installing: w }))
    expect(await now(saved)).toBe('waiting')
    w.become('installed')
    w.become('activating')
    expect(await now(saved)).toBe('waiting')
    w.become('activated')
    expect(await now(saved)).toBe('waiting')
    sw.takeOver(w)
    expect(await saved).toBe(true)
  })

  it('not when the worker gave up, or there is none', async () => {
    const [sw, w] = [new FakeContainer(), new FakeWorker('installing')]
    const saved = appSaved(sw, reg({ installing: w }))
    w.become('redundant')
    expect(await saved).toBe(false)
    expect(await appSaved(sw, undefined)).toBe(false)
    expect(await appSaved(sw, reg({}))).toBe(false)
  })

  it('a page loaded past the copy (Ctrl+F5) asks once to be served from it', async () => {
    const [sw, w] = [new FakeContainer(), new FakeWorker('activated')]
    w.onMessage = () => setTimeout(() => sw.takeOver(w))
    expect(await appSaved(sw, reg({ active: w }))).toBe(true)
    expect(w.got).toEqual([{ type: CLAIM }])
    // The worker of a build without the answer: not saved, after a while.
    expect(await appSaved(new FakeContainer(), reg({ active: new FakeWorker('activated') }), 10)).toBe(false)
  })

  it('the worker answers that message and no other', () => {
    let [claimed, listener] = [0, (_: unknown) => {}]
    const self = { addEventListener: (type: string, f: (e: unknown) => void) => type === 'message' && (listener = f), clients: { claim: () => claimed++ } }
    new Function('self', claimWorker)(self)
    const waitUntil = () => {}
    listener({ data: { type: 'SKIP_WAITING' }, waitUntil })
    listener({ data: null, waitUntil })
    expect(claimed).toBe(0)
    listener({ data: { type: CLAIM }, waitUntil })
    expect(claimed).toBe(1)
  })
})
