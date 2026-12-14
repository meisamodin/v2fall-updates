import assert from 'node:assert'
import { merge, top } from '../functions/cip.js'
import { cfIp } from '../lib/cfip.js'
assert(cfIp('104.16.1.2')); assert(!cfIp('8.8.8.8')); assert(!cfIp('104.16.1.2.3')); assert(!cfIp('evil'))
let c = merge(null, 44244, [['104.16.1.2', 120], ['8.8.8.8', 10], ['172.67.1.1', 300]], 1000)
assert.deepEqual(Object.keys(c.m).sort(), ['104.16.1.2', '172.67.1.1'])
c = merge(c, 44244, [['172.67.1.1', 280]], 1100); c = merge(c, 44244, [['172.67.1.1', 260]], 1200)
const t = top(c, 1300); assert.equal(t[0].ip, '172.67.1.1'); assert.equal(t[0].n, 3)
assert.equal(top(c, 1000 + 13 * 3600).length, 0)
console.log('cip ok')
