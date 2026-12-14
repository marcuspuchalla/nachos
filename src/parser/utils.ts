/**
 * Common utility functions for CBOR parsing
 */

/**
 * Converts hex string to Uint8Array
 *
 * Validates even length and hex-only characters.
 *
 * @param hex - Hex string (e.g., "1864")
 * @returns Byte array
 */
export const hexToBytes = (hex: string): Uint8Array => {
  if (hex.length === 0) {
    return new Uint8Array(0)
  }
  if (hex.length % 2 !== 0) {
    throw new Error('Hex string must have even length')
  }
  if (!/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error(`Invalid hex character in: ${hex}`)
  }
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    const high = hex.charCodeAt(i * 2), low = hex.charCodeAt(i * 2 + 1)
    bytes[i] = (((high & 15) + (high > 57 ? 9 : 0)) << 4) | ((low & 15) + (low > 57 ? 9 : 0))
  }
  return bytes
}

/**
 * Converts Uint8Array to hex string
 *
 * @param bytes - Byte array
 * @returns Hex string (e.g., "1864")
 */
const HEX_BYTES = Array.from({ length: 256 }, (_, n) => n.toString(16).padStart(2, '0'))
export const bytesToHex = (bytes: Uint8Array): string => {
  // Bound temporary arrays and reuse byte spellings for large wire values.
  const chunks: string[] = []
  for (let start = 0; start < bytes.length; start += 4096) {
    const size = Math.min(4096, bytes.length - start), chunk = new Array<string>(size)
    for (let i = 0; i < size; i++) chunk[i] = HEX_BYTES[bytes[start + i]!]!
    chunks.push(chunk.join(''))
  }
  return chunks.join('')
}

/**
 * Reads a single byte from buffer at offset
 * 
 * @param buffer - Data buffer
 * @param offset - Byte offset
 * @returns Byte value (0-255)
 */
export const readByte = (buffer: Uint8Array, offset: number): number => {
  if (offset >= buffer.length) {
    throw new Error(`Offset ${offset} is out of bounds (buffer length: ${buffer.length})`)
  }
  const byte = buffer[offset]
  if (byte === undefined) {
    throw new Error(`Unexpected undefined byte at offset ${offset}`)
  }
  return byte
}

/**
 * Reads unsigned integer of specified byte length (big-endian)
 * 
 * @param buffer - Data buffer
 * @param offset - Starting byte offset
 * @param length - Number of bytes to read (1-8)
 * @returns Integer value
 */
export const readUint = (buffer: Uint8Array, offset: number, length: number): number => {
  if (length < 1 || length > 8) {
    throw new Error(`Invalid length: ${length} (must be 1-8)`)
  }
  if (offset + length > buffer.length) {
    throw new Error(`Cannot read ${length} bytes at offset ${offset} (buffer length: ${buffer.length})`)
  }
  
  let result = 0
  for (let i = 0; i < length; i++) {
    result = result * 256 + readByte(buffer, offset + i)
  }
  // Guard against silent precision loss: values above 2^53 cannot be represented
  // exactly as a JS number. Callers needing the full 64-bit range must use
  // readBigUint instead (this helper is only invoked for <= 4-byte fields).
  if (result > Number.MAX_SAFE_INTEGER) {
    throw new Error(`Value at offset ${offset} (${length} bytes) exceeds MAX_SAFE_INTEGER; use readBigUint`)
  }
  return result
}

/**
 * Reads unsigned BigInt of specified byte length (big-endian)
 * 
 * @param buffer - Data buffer
 * @param offset - Starting byte offset
 * @param length - Number of bytes to read (1-8)
 * @returns BigInt value
 */
export const readBigUint = (buffer: Uint8Array, offset: number, length: number): bigint => {
  if (length < 1 || length > 8) {
    throw new Error(`Invalid length: ${length} (must be 1-8)`)
  }
  if (offset + length > buffer.length) {
    throw new Error(`Cannot read ${length} bytes at offset ${offset} (buffer length: ${buffer.length})`)
  }
  
  let result = 0n
  for (let i = 0; i < length; i++) {
    result = result * 256n + BigInt(readByte(buffer, offset + i))
  }
  return result
}

/**
 * Extracts major type and additional info from initial byte
 *
 * @param initialByte - First byte of CBOR item
 * @returns Object with majorType (0-7) and additionalInfo (0-31)
 */
export const extractCborHeader = (initialByte: number): { majorType: number; additionalInfo: number } => {
  return {
    majorType: initialByte >> 5,
    additionalInfo: initialByte & 0x1f
  }
}

/**
 * Strictly validate UTF-8 encoding
 *
 * Rejects:
 * - Overlong encodings (security vulnerability)
 * - Surrogate halves (U+D800-U+DFFF)
 * - Values beyond U+10FFFF
 * - Invalid start bytes (0xC0, 0xC1, 0xF5-0xFF)
 * - Incomplete sequences
 *
 * @param bytes - UTF-8 bytes to validate
 * @throws Error if validation fails
 */
export function validateUtf8Strict(bytes: Uint8Array): void {
  let i = 0

  while (i < bytes.length) {
    const byte = bytes[i]
    if (byte === undefined) {
      throw new Error(`Unexpected undefined byte at position ${i}`)
    }

    // Invalid start bytes
    if (byte === 0xC0 || byte === 0xC1 || byte >= 0xF5) {
      throw new Error(
        `Invalid UTF-8 start byte 0x${byte.toString(16).padStart(2, '0')} at position ${i}`
      )
    }

    // 1-byte sequence (ASCII: 0x00-0x7F)
    if (byte < 0x80) {
      i++
      continue
    }

    // 2-byte sequence (0xC2-0xDF)
    if (byte >= 0xC2 && byte <= 0xDF) {
      if (i + 1 >= bytes.length) {
        throw new Error(`Incomplete UTF-8 sequence at position ${i}`)
      }

      const byte2 = bytes[i + 1]
      if (byte2 === undefined) {
        throw new Error(`Incomplete UTF-8 sequence at position ${i}`)
      }
      if ((byte2 & 0xC0) !== 0x80) {
        throw new Error(`Invalid UTF-8 continuation byte at position ${i + 1}`)
      }

      // Check for overlong encoding
      const codepoint = ((byte & 0x1F) << 6) | (byte2 & 0x3F)
      if (codepoint < 0x80) {
        throw new Error(
          `Overlong UTF-8 encoding at position ${i}: ` +
          `U+${codepoint.toString(16).padStart(4, '0').toUpperCase()} ` +
          `encoded as 2 bytes (should be 1 byte)`
        )
      }

      i += 2
      continue
    }

    // 3-byte sequence (0xE0-0xEF)
    if (byte >= 0xE0 && byte <= 0xEF) {
      if (i + 2 >= bytes.length) {
        throw new Error(`Incomplete UTF-8 sequence at position ${i}`)
      }

      const byte2 = bytes[i + 1]
      const byte3 = bytes[i + 2]

      if (byte2 === undefined || byte3 === undefined) {
        throw new Error(`Incomplete UTF-8 sequence at position ${i}`)
      }

      if ((byte2 & 0xC0) !== 0x80 || (byte3 & 0xC0) !== 0x80) {
        throw new Error(
          `Invalid UTF-8 continuation byte at position ${i + 1} or ${i + 2}`
        )
      }

      const codepoint = ((byte & 0x0F) << 12) | ((byte2 & 0x3F) << 6) | (byte3 & 0x3F)

      // Check for overlong encoding
      if (codepoint < 0x800) {
        throw new Error(
          `Overlong UTF-8 encoding at position ${i}: ` +
          `U+${codepoint.toString(16).padStart(4, '0').toUpperCase()} ` +
          `encoded as 3 bytes (should be 2 bytes or less)`
        )
      }

      // Check for surrogate range (U+D800-U+DFFF are invalid)
      if (codepoint >= 0xD800 && codepoint <= 0xDFFF) {
        throw new Error(
          `Invalid UTF-8 surrogate codepoint U+${codepoint.toString(16).padStart(4, '0').toUpperCase()} ` +
          `at position ${i} (surrogates are not valid Unicode scalar values)`
        )
      }

      i += 3
      continue
    }

    // 4-byte sequence (0xF0-0xF4)
    if (byte >= 0xF0 && byte <= 0xF4) {
      if (i + 3 >= bytes.length) {
        throw new Error(`Incomplete UTF-8 sequence at position ${i}`)
      }

      const byte2 = bytes[i + 1]
      const byte3 = bytes[i + 2]
      const byte4 = bytes[i + 3]

      if (byte2 === undefined || byte3 === undefined || byte4 === undefined) {
        throw new Error(`Incomplete UTF-8 sequence at position ${i}`)
      }

      if ((byte2 & 0xC0) !== 0x80 || (byte3 & 0xC0) !== 0x80 || (byte4 & 0xC0) !== 0x80) {
        throw new Error(
          `Invalid UTF-8 continuation byte at position ${i + 1}, ${i + 2}, or ${i + 3}`
        )
      }

      const codepoint =
        ((byte & 0x07) << 18) |
        ((byte2 & 0x3F) << 12) |
        ((byte3 & 0x3F) << 6) |
        (byte4 & 0x3F)

      // Check for overlong encoding
      if (codepoint < 0x10000) {
        throw new Error(
          `Overlong UTF-8 encoding at position ${i}: ` +
          `U+${codepoint.toString(16).padStart(6, '0').toUpperCase()} ` +
          `encoded as 4 bytes (should be 3 bytes or less)`
        )
      }

      // Check maximum codepoint (U+10FFFF)
      if (codepoint > 0x10FFFF) {
        throw new Error(
          `UTF-8 codepoint U+${codepoint.toString(16).padStart(6, '0').toUpperCase()} ` +
          `exceeds maximum U+10FFFF at position ${i}`
        )
      }

      i += 4
      continue
    }

    // If we get here, it's an invalid byte
    throw new Error(
      `Invalid UTF-8 byte 0x${byte.toString(16).padStart(2, '0')} at position ${i}`
    )
  }
}

/**
 * Validate integer is in canonical (shortest) form
 */
export function validateCanonicalInteger(value: number | bigint, ai: number): void {
  const v = typeof value === 'bigint' ? value : BigInt(value)

  // Values 0-23 must use direct encoding (AI = value)
  if (v >= 0n && v <= 23n && ai !== Number(v)) {
    throw new Error(
      `Non-canonical integer: value ${v} must use AI ${v}, not AI ${ai}`
    )
  }

  // Values 24-255 must use 1-byte encoding (AI = 24)
  if (v >= 24n && v <= 255n && ai !== 24) {
    throw new Error(
      `Non-canonical integer: value ${v} must use AI 24 (1-byte), not AI ${ai}`
    )
  }

  // Values 256-65535 must use 2-byte encoding (AI = 25)
  if (v >= 256n && v <= 65535n && ai !== 25) {
    throw new Error(
      `Non-canonical integer: value ${v} must use AI 25 (2-byte), not AI ${ai}`
    )
  }

  // Values 65536-4294967295 must use 4-byte encoding (AI = 26)
  if (v >= 65536n && v <= 4294967295n && ai !== 26) {
    throw new Error(
      `Non-canonical integer: value ${v} must use AI 26 (4-byte), not AI ${ai}`
    )
  }

  // Values > 4294967295 must use 8-byte encoding (AI = 27)
  if (v > 4294967295n && ai !== 27) {
    throw new Error(
      `Non-canonical integer: value ${v} must use AI 27 (8-byte), not AI ${ai}`
    )
  }
}

/**
 * Compare two byte arrays lexicographically
 * Returns: -1 if a < b, 0 if a === b, 1 if a > b
 */
export function compareBytes(a: Uint8Array, b: Uint8Array): number {
  if (!a || !b) {
    throw new Error('compareBytes: arguments cannot be null or undefined')
  }

  // Shorter arrays come first
  if (a.length !== b.length) {
    return a.length - b.length
  }

  // Same length: lexicographic comparison
  for (let i = 0; i < a.length; i++) {
    const byteA = a[i]
    const byteB = b[i]
    if (byteA === undefined || byteB === undefined) {
      throw new Error(`Unexpected undefined byte at index ${i}`)
    }
    if (byteA !== byteB) {
      return byteA - byteB
    }
  }

  return 0 // Equal
}

/**
 * Compare two byte arrays in pure bytewise lexicographic order.
 * This is RFC 8949 Section 4.2.1 "Core Deterministic Encoding" ordering:
 * compare byte-by-byte; if one is a prefix of the other, the shorter sorts first.
 * (Contrast with compareBytes above, which sorts length-first per RFC 7049 §3.9.)
 */
export function compareBytesLexicographic(a: Uint8Array, b: Uint8Array): number {
  if (!a || !b) {
    throw new Error('compareBytesLexicographic: arguments cannot be null or undefined')
  }
  const min = Math.min(a.length, b.length)
  for (let i = 0; i < min; i++) {
    const byteA = a[i]!
    const byteB = b[i]!
    if (byteA !== byteB) {
      return byteA - byteB
    }
  }
  return a.length - b.length
}

/**
 * Compare two encoded map keys according to the requested ordering.
 *
 * @param order - 'length-first' (CIP-21 / RFC 7049 §3.9, default) or
 *                'bytewise' (RFC 8949 §4.2.1 core deterministic)
 */
export function compareMapKeys(
  a: Uint8Array,
  b: Uint8Array,
  order: 'length-first' | 'bytewise' = 'length-first'
): number {
  return order === 'bytewise' ? compareBytesLexicographic(a, b) : compareBytes(a, b)
}

/**
 * Serializes a CBOR value to a normalized string for comparison
 * Used for detecting duplicates in sets and ensuring uniqueness
 *
 * @param value - CBOR value to serialize
 * @returns Normalized string representation
 */
export function serializeValueForComparison(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'number') return `num:${Object.is(value, -0) ? '-0' : value}`
  if (typeof value === 'bigint') return `num:${value}`
  if (typeof value === 'string') return `str:${JSON.stringify(value)}`
  if (value instanceof Uint8Array) return `bytes:${bytesToHex(value)}`
  if (Array.isArray(value)) return frame('array', value.map(serializeValueForComparison))
  if (typeof value === 'object') {
    if ('type' in value && value.type === 'cbor-byte-string' && 'bytes' in value) return serializeValueForComparison(value.bytes)
    if ('type' in value && value.type === 'cbor-text-string' && 'text' in value) return serializeValueForComparison(value.text)
    if ('tag' in value && 'value' in value) return frame('tag', [String(value.tag), serializeValueForComparison(value.value)])
    if ('simpleValue' in value) return `simple:${value.simpleValue}`
    const entries = value instanceof Map ? [...value.entries()] : Object.entries(value)
    return frame('map', entries.map(([k, v]) => frame('pair', [serializeValueForComparison(k), serializeValueForComparison(v)])).sort())
  }
  throw new Error(`Unsupported CBOR comparison type: ${typeof value}`)
}

/**
 * Checks if a set (array) contains duplicate values
 * Uses serialization-based comparison to handle nested structures
 *
 * @param items - Array of CBOR values
 * @returns True if duplicates found, false otherwise
 */
export function hasDuplicates(items: unknown[]): boolean {
  const seen = new Set<string>()

  for (const item of items) {
    const serialized = serializeValueForComparison(item)
    if (seen.has(serialized)) {
      return true
    }
    seen.add(serialized)
  }

  return false
}

// Length prefixes avoid recursively escaping nested JSON strings during key comparison.
export function frame(kind: string, parts: string[]): string {
  return kind + ':' + parts.map(part => part.length + ':' + part).join('')
}
