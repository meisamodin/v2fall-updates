import assert from 'node:assert'
import { parseSupport } from '../functions/ai/agent.js'
let r = parseSupport('```json\n{"say":"Hi","handoff":true,"fa":"سلام","lang":"EN"}\n```')
assert.equal(r.say, 'Hi'); assert.equal(r.handoff, true); assert.equal(r.fa, 'سلام'); assert.equal(r.lang, 'en')
r = parseSupport('plain words'); assert.equal(r.say, 'plain words'); assert.equal(r.handoff, false)
r = parseSupport('{"say":"x","handoff":"no"}'); assert.equal(r.handoff, false)
console.log('support ok')
