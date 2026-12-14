import { ALL_ENTRIES_SYMBOL, DEFAULT_LIMITS, INDEFINITE_SYMBOL } from './types'
import type { CborValue, ParseOptions, ParseResult } from './types'
import { hexToBytes } from './utils'

// Only the default value API can borrow the input synchronously. A byte string
// that escapes the reader always gets its own storage. For richer wire types,
// profiles or invalid data, defer to the scanner for the authoritative result.
const fallback = Symbol('use scanner')
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
const limits = DEFAULT_LIMITS

class Reader {
  pos = 0
  allocated = 0
  nextCheck = 4096
  tags = 0
  readonly start: number
  constructor(readonly bytes: Uint8Array) {
    // Smaller payloads cannot reach the first periodic clock check.
    this.start = bytes.length >= this.nextCheck ? Date.now() : 0
  }

  read(depth: number): CborValue | typeof fallback {
    if (this.allocated > limits.maxOutputSize) return fallback
    const b = this.bytes
    const initial = b[this.pos++]
    if (initial === undefined) return fallback
    if (this.pos >= this.nextCheck && this.start !== 0) {
      this.nextCheck = this.pos + 4096
      if (Date.now() - this.start > limits.maxParseTime) throw new Error('Parse timeout: exceeded ' + limits.maxParseTime + 'ms limit')
    }
    if (initial < 24) { this.allocated += 8; return initial }
    if (initial >= 32 && initial < 56) { this.allocated += 8; return 31 - initial }
    if (initial >= 224) {
      if (initial < 244 || initial > 247) return fallback
      this.allocated += 8
      return initial === 246 ? null : initial === 247 ? undefined : initial === 245
    }
    let n = initial & 31
    if (n >= 24) {
      const i = this.pos
      if (n === 24) { this.pos++; n = b[i]! }
      else if (n === 25) { this.pos += 2; n = (b[i]! << 8) | b[i+1]! }
      else if (n === 26) { this.pos += 4; n = b[i]! * 16777216 + ((b[i+1]! << 16) | (b[i+2]! << 8) | b[i+3]!) }
      else if (n === 27 && initial < 64 && i + 8 <= b.length) {
        this.pos += 8
        this.allocated += 8
        const arg = new DataView(b.buffer, b.byteOffset + i, 8).getBigUint64(0)
        const value = initial < 32 ? arg : -1n - arg
        return value >= -9007199254740991n && value <= 9007199254740991n ? Number(value) : value
      } else if (initial === 159 || initial === 191) n = -1
      else return fallback
      if (this.pos > b.length) return fallback
    }
    if (initial < 64) { this.allocated += 8; return initial < 32 ? n : -1 - n }
    if (initial >= 192) {
      // The scanner owns bignum conversion and Plutus constructor annotations.
      if (n === 2 || n === 3 || n === 102 || (n >= 121 && n <= 127) ||
        (n >= 1280 && n <= 1400) || this.tags >= limits.maxTagDepth) return fallback
      this.allocated += 16
      this.tags++
      const value = this.read(depth)
      this.tags--
      return value === fallback ? fallback : { tag: n, value }
    }
    if (n > b.length - this.pos) return fallback
    if (initial < 128) {
      if (n > limits.maxStringLength) return fallback
      const start = this.pos
      this.pos += n
      this.allocated += initial < 96 ? n : 2 * n
      if (initial < 96) return new Uint8Array(b.subarray(start, this.pos))
      return text(b, start, n)
    }
    if (depth >= limits.maxDepth) return fallback
    if (n < 0) return this.indefinite(depth, initial === 159)
    if (initial < 160) {
      if (n > limits.maxArrayLength) return fallback
      // Keep runs of small integers in a single tight loop.
      this.allocated += n * 8
      let integers = n
      const array = new Array<CborValue>(n)
      let pos = this.pos
      for (let i = 0; i < n; i++) {
        const first = b[pos]
        if (first === undefined) return fallback
        if (first < 24) { array[i] = first; pos++ }
        else if (first === 24 && pos + 1 < b.length) { array[i] = b[pos + 1]!; pos += 2 }
        else if (first === 25 && pos + 2 < b.length) {
          array[i] = (b[pos + 1]! << 8) | b[pos + 2]!
          pos += 3
        } else if (first >= 32 && first < 56) { array[i] = 31 - first; pos++ }
        else if (first >= 96 && first < 120 && pos + 1 + (first - 96) <= b.length) {
          const length = first - 96
          integers--
          this.allocated += 2 * length
          array[i] = text(b, pos + 1, length)
          pos += length + 1
        } else {
          integers--
          this.pos = pos
          const item = this.read(depth + 1)
          if (item === fallback) return fallback
          array[i] = item
          pos = this.pos
        }
      }
      this.allocated += integers * 8
      this.pos = pos
      return array
    }
    if (n > limits.maxMapSize || n * 2 > b.length - this.pos) return fallback
    return this.map(depth, n)
  }

  indefinite(depth: number, array: boolean): CborValue | typeof fallback {
    if (!array) return this.map(depth, -1)
    const result: CborValue[] = []
    while (this.bytes[this.pos] !== 255) {
      if (result.length >= limits.maxArrayLength) return fallback
      this.allocated += 8
      const value = this.read(depth + 1)
      if (value === fallback) return fallback
      result.push(value)
    }
    this.pos++
    Object.defineProperty(result, INDEFINITE_SYMBOL, { value: true, configurable: true })
    return result
  }

  map(depth: number, n: number): CborValue | typeof fallback {
    const result = new Map<CborValue, CborValue>()
    const entries = new Array<[CborValue, CborValue]>(n < 0 ? 0 : n)
    for (let i = 0; n < 0 || i < n; i++) {
      if (n < 0 && this.bytes[this.pos] === 255) { this.pos++; break }
      if (i >= limits.maxMapSize) return fallback
      this.allocated += 16
      const key = this.read(depth + 1)
      // Only integer and text keys have the same equality rules in this subset.
      if ((typeof key !== 'number' && typeof key !== 'bigint' && typeof key !== 'string') || result.has(key)) return fallback
      const value = this.read(depth + 1)
      if (value === fallback) return fallback
      result.set(key, value)
      entries[i] = [key, value]
    }
    if (n < 0) Object.defineProperty(result, INDEFINITE_SYMBOL, { value: true, configurable: true })
    Object.defineProperty(result, ALL_ENTRIES_SYMBOL, { value: entries, configurable: true })
    return result
  }
}

// Avoid a typed-array view and a native decoder call for short ASCII text.
function text(bytes: Uint8Array, start: number, length: number): string {
  const end = start + length
  if (length <= 8) {
    // One conversion avoids intermediate strings. Keep the UTF-8 decoder
    // authoritative for non-ASCII, including BOM and replacement behavior.
    let bits = 0
    for (let i = start; i < end; i++) bits |= bytes[i]!
    if (bits < 128) {
      const a = bytes[start]!, b = bytes[start+1]!, c = bytes[start+2]!, d = bytes[start+3]!
      const e = bytes[start+4]!, f = bytes[start+5]!, g = bytes[start+6]!, h = bytes[start+7]!
      switch (length) {
        case 0: return ''
        case 1: return String.fromCharCode(a)
        case 2: return String.fromCharCode(a,b)
        case 3: return String.fromCharCode(a,b,c)
        case 4: return String.fromCharCode(a,b,c,d)
        case 5: return String.fromCharCode(a,b,c,d,e)
        case 6: return String.fromCharCode(a,b,c,d,e,f)
        case 7: return String.fromCharCode(a,b,c,d,e,f,g)
        case 8: return String.fromCharCode(a,b,c,d,e,f,g,h)
      }
    }
  } else if (length <= 16) {
    let result = ''
    for (let i = start; i < end; i++) {
      const byte = bytes[i]!
      if (byte >= 128) return decoder.decode(bytes.subarray(start, end))
      result += String.fromCharCode(byte)
    }
    return result
  }
  return decoder.decode(bytes.subarray(start, end))
}

export function readValue(input: string | Uint8Array, options?: ParseOptions): ParseResult | undefined {
  if (options !== undefined) {
    const keys = Object.getOwnPropertyNames(options)
    if (keys.length && (keys.length !== 1 || keys[0] !== 'allowTrailingData')) return
    if (Object.getPrototypeOf(options) !== Object.prototype) return
  }
  let bytes: Uint8Array
  if (typeof input === 'string') {
    const hex = input.replace(/\s/g, '')
    if (hex.length > limits.maxInputSize * 2) return
    bytes = hexToBytes(hex)
  } else {
    if (!(input instanceof Uint8Array) || input.length > limits.maxInputSize ||
      (typeof SharedArrayBuffer !== 'undefined' && input.buffer instanceof SharedArrayBuffer)) return
    bytes = input
  }
  const reader = new Reader(bytes)
  const value = reader.read(0)
  if (reader.allocated > limits.maxOutputSize) throw new Error('Output size exceeds limit of ' + limits.maxOutputSize + ' bytes')
  if (value === fallback) return
  if (options?.allowTrailingData === false && reader.pos !== bytes.length) return
  return { value, bytesRead: reader.pos }
}
