/**
 * Write src/data/particles.json: for each word whose reading has は / へ / を said as a particle
 * (こんにちは, 実は, 気を付ける), the positions of those kana, so the romaji under the word reads
 * konnichiwa / jitsuwa / kiotsukeru. Run after `npm run data:merge`; `npm run validate` checks it is current.
 *
 *   npm run data:particles
 */
import { writeJson } from './lib/paths.ts'
import { computeParticles, loadTokenizer, PARTICLES_FILE } from './lib/particles.ts'

const particles = computeParticles(await loadTokenizer())
writeJson(PARTICLES_FILE, particles)
console.log(`${Object.keys(particles).length} words with a particle は / へ / を → ${PARTICLES_FILE}`)
