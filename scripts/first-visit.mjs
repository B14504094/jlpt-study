// What a first visit downloads: the files of the service worker's precache list, as sent (Accept-Encoding: gzip) and unpacked.
import { gunzipSync } from 'node:zlib'
import https from 'node:https'
const base = process.argv[2] ?? 'https://b14504094.github.io/jlpt-study/'
const get = (u) => new Promise((ok, no) => https.get(u, { headers: { 'accept-encoding': 'gzip' } }, (r) => { const b = []; r.on('data', (x) => b.push(x)); r.on('end', () => { const raw = Buffer.concat(b); ok({ status: r.statusCode, sent: raw.length, body: r.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw }) }) }).on('error', no))
const sw = (await get(base + 'sw.js')).body.toString()
const urls = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1])
let sent = 0, raw = 0, bad = 0
for (let i = 0; i < urls.length; i += 12) for (const r of await Promise.all(urls.slice(i, i + 12).map((u) => get(base + u)))) { sent += r.sent; raw += r.body.length; if (r.status !== 200) bad++ }
console.log(urls.length, 'files', (sent / 1e6).toFixed(2), 'MB sent', (raw / 1e6).toFixed(2), 'MB unpacked', bad, 'not 200')
