/** Exercise the built package in every supported runtime without loading Vitest. */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as esm from '../dist/index.js'
const cjs = createRequire(import.meta.url)('../dist/index.cjs')

for (const { decode, decodeLossless, encodeLossless } of [esm, cjs]) {
  for (const hex of ['820102','9fbf011bffffffffffffffffffff','d901028100','d8184100','f98000','bf61614100ff']) {
    const input = Buffer.from(hex, 'hex')
    const { node, value } = decodeLossless(input)
    assert.deepEqual(decode(input), { value, bytesRead: input.length })
    assert.equal(encodeLossless(node).hex, hex)
  }
  assert.throws(() => decode('1800', { profile: 'deterministic' }))
  assert.throws(() => decode('8201'))
}
