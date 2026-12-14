import { describe, it, expect } from 'vitest'
import { decode, decodeLossless, encode } from '../index'
import { ALL_ENTRIES_SYMBOL } from '../parser/types'

function compare(bytes: Uint8Array, trailing = true) {
  const options = { allowTrailingData: trailing }
  let reference: ReturnType<typeof decodeLossless>
  try { reference = decodeLossless(bytes, options) }
  catch {
    expect(() => decode(bytes, options)).toThrow()
    return
  }
  const result = decode(bytes, options)
  expect(result).toStrictEqual({ value: reference.value, bytesRead: reference.bytesRead })
  if (result.value instanceof Map) {
    expect(Reflect.get(result.value, ALL_ENTRIES_SYMBOL)).toStrictEqual(Reflect.get(reference.value as Map<unknown,unknown>, ALL_ENTRIES_SYMBOL))
  }
}

describe('value-only reader differential checks', () => {
  it('agrees with the scanner for every initial byte and truncated headers', () => {
    for (let first = 0; first < 256; first++) {
      for (const n of [1,2,3,5,9,26]) {
        const input = new Uint8Array(n)
        input[0] = first
        compare(input, n % 2 === 1)
      }
    }
  })
  it('agrees on mixed arrays, maps, UTF-8, numeric boundaries and wire-only types', () => {
    const fixtures = [
      '8417f5f6f7', '839f01ff81d86400f4', '823affffffff1affffffff',
      'a20100016161','a20101f93c0002','a242010203610104','a263616263820102016178',
      '63616280','63efbbbf','6441e282ac','5f41014102ff','d9d9f701',
      '1bffffffffffffffff','3b001fffffffffffff','f97e01','f98000','f90000','f815',
      '81'.repeat(100)+'01', '81'.repeat(101)+'01','992711'+'01'.repeat(10001)
    ]
    for (const hex of fixtures) {
      const buf = Buffer.from(hex, 'hex')
      compare(buf)
      compare(Buffer.concat([buf, Buffer.from([1])]), false)
      if (buf.length < 50) for (let i=0; i<buf.length; i++) compare(buf.subarray(0,i))
    }
  })
  it('preserves copied bytes and map metadata and respects custom options', () => {
    const input = Buffer.from('a16161420102', 'hex')
    const result = decode(input)
    input.fill(0)
    expect(encode(result.value as never).hex).toBe('a16161420102')
    expect(() => decode('820102', { limits: { maxArrayLength: 1 } })).toThrow(/limit/)
    expect(() => decode('61ff', { validateUtf8Strict: true })).toThrow()
    expect(() => decode('1800', { profile: 'deterministic' })).toThrow()
    expect(() => decode('0102', { allowTrailingData: false })).toThrow(/Trailing/)
    expect(() => decode('1800', Object.defineProperty({}, 'strict', { value: true }))).toThrow()
  })
})
