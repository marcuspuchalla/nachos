import { decodeLossless, nodeToDiagnostic } from './parser/lossless'
/**
 * NACHOS - Not Another CBOR Handling Object System
 *
 * RFC 8949 CBOR (Concise Binary Object Representation) encoder and decoder
 * with full source map support for interactive debugging.
 *
 * @module @marcuspuchalla/nachos
 * @see https://datatracker.ietf.org/doc/html/rfc8949
 *
 * @example
 * ```typescript
 * // Simple decoding
 * import { decode } from '@marcuspuchalla/nachos'
 * const result = decode('1864')  // { value: 100, bytesRead: 2 }
 *
 * // Simple encoding
 * import { encode } from '@marcuspuchalla/nachos'
 * const { hex, bytes } = encode(100)  // hex: "1864"
 *
 * // With source maps for debugging
 * import { decodeWithSourceMap } from '@marcuspuchalla/nachos'
 * const { value, sourceMap } = decodeWithSourceMap('d87980')
 * // sourceMap links hex bytes to decoded values
 * ```
 */

// Re-export from parser (decoder)
export { useCborParser } from './parser/composables/useCborParser'
export { useCborInteger } from './parser/composables/useCborInteger'
export { useCborString } from './parser/composables/useCborString'
export { useCborCollection } from './parser/composables/useCborCollection'
export { useCborFloat } from './parser/composables/useCborFloat'
export { useCborTag } from './parser/composables/useCborTag'
export { useCborDiagnostic } from './parser/composables/useCborDiagnostic'
export type { DiagnosticOptions } from './parser/composables/useCborDiagnostic'

// Re-export utilities
export { PathBuilder } from './parser/utils/pathBuilder'

// Re-export from encoder
export { useCborEncoder } from './encoder/composables/useCborEncoder'
export { useCborIntegerEncoder } from './encoder/composables/useCborIntegerEncoder'
export { useCborStringEncoder } from './encoder/composables/useCborStringEncoder'
export { useCborCollectionEncoder } from './encoder/composables/useCborCollectionEncoder'
export { useCborSimpleEncoder } from './encoder/composables/useCborSimpleEncoder'

// Re-export types
export type {
  // Parser types
  ParseResult,
  ParseResultWithMap,
  ParseOptions,
  ParseError,
  ParserLimits,
  CborContext,
  CborValue,
  CborMap,
  TaggedValue,
  PlutusData,
  PlutusConstr,
  PlutusMap,
  PlutusList,
  PlutusInt,
  PlutusBytes,
  SourceMapEntry,
  Result
} from './parser/types'

export {
  // Default options
  DEFAULT_OPTIONS,
  DEFAULT_LIMITS,
  // Enums
  CborMajorType,
  CborAdditionalInfo,
  CborSimpleValue,
  CborTag
} from './parser/types'

export type {
  // Encoder types
  EncodeResult,
  EncodeOptions,
  EncodableValue,
  EncodeContext
} from './encoder/types'

export {
  DEFAULT_ENCODE_OPTIONS
} from './encoder/types'

// Re-export the Cardano application layer (era detection, Cardano CBOR decoder
// with source maps, CIP-25 NFT metadata parser, Cardano helpers). Built on top
// of the RFC 8949 base above and consolidated from the cbor.app fork.
export {
  useCardanoCborDecoder,
  useCardanoEraDetector,
  useCardanoHelpers,
  useCip25Parser,
  // Era detection tables / helpers
  TRANSACTION_BODY_FIELDS,
  CERTIFICATE_TYPE_INDICES,
  ERA_INFO,
  ERA_REQUIRED_FIELDS,
  ERA_ORDER,
  compareEras,
  getMinimumEra
} from './cardano'

export type {
  // Cardano CBOR decoder types
  CardanoSourceMapEntry,
  CardanoParseResult,
  // Cardano helper types
  CardanoAddress,
  CardanoTransaction,
  CardanoTransactionBody,
  CardanoTransactionOutput,
  CardanoWitnessSet,
  CardanoHelperPlutusData,
  // CIP-25 types
  Cip25File,
  Cip25AssetMetadata,
  Cip25Asset,
  Cip25ParseResult,
  Cip25ValidationResult,
  // Era detection types
  CardanoEra,
  EraInfo,
  CipReference,
  EraDetectionResult,
  EraMarker,
  MarkerType,
  EraReference,
  TransactionInfo,
  CertificateType,
  ScriptType
} from './cardano'

// Convenience exports with cleaner names for library users
import { useCborParser } from './parser/composables/useCborParser'
import { useCborEncoder } from './encoder/composables/useCborEncoder'
import type { ParseResult, ParseResultWithMap, ParseOptions } from './parser/types'
import type { EncodeResult, EncodeOptions, EncodableValue } from './encoder/types'

const { parse: parseValue } = useCborParser()

/**
 * Decode CBOR data to JavaScript value
 *
 * Accepts either a hex string or a Uint8Array of raw CBOR bytes.
 * When passing a Uint8Array, the bytes are used directly without
 * hex conversion, which is more efficient for binary sources
 * (WebSocket, fetch, file I/O, etc.).
 *
 * @param input - CBOR data as hex string (e.g., "1864") or Uint8Array
 * @param options - Optional parser configuration
 * @returns Decoded value and number of bytes consumed
 *
 * @throws {Error} If input is invalid or malformed CBOR
 *
 * @example
 * ```typescript
 * // Decode from hex string
 * decode('1864')  // { value: 100, bytesRead: 2 }
 *
 * // Decode from Uint8Array (zero-copy, no hex conversion)
 * decode(new Uint8Array([0x18, 0x64]))  // { value: 100, bytesRead: 2 }
 *
 * // Decode string
 * decode('6449455446')  // { value: "IETF", bytesRead: 5 }
 *
 * // Decode array
 * decode('83010203')  // { value: [1, 2, 3], bytesRead: 4 }
 *
 * // With strict validation
 * decode('1864', { strict: true })
 *
 * // With canonical validation
 * decode('a16161 01', { validateCanonical: true })
 * ```
 *
 * @see {@link https://datatracker.ietf.org/doc/html/rfc8949 | RFC 8949}
 */
export function decode(input: string | Uint8Array, options?: ParseOptions): ParseResult {
  return parseValue(input, options)
}

/**
 * Decode CBOR data with source map generation
 *
 * Source maps provide bidirectional linking between hex bytes and decoded values,
 * enabling interactive debugging visualizations.
 *
 * Accepts either a hex string or a Uint8Array of raw CBOR bytes.
 *
 * @param input - CBOR data as hex string or Uint8Array
 * @param options - Optional parser configuration
 * @returns Decoded value, byte count, and source map
 *
 * @example
 * ```typescript
 * const { value, sourceMap } = decodeWithSourceMap('d87980')
 * // value: { tag: 121, value: [] }
 * // sourceMap: [
 * //   { path: '', start: 0, end: 3, majorType: 6, type: 'Tag 121', children: ['.value'] },
 * //   { path: '.value', start: 2, end: 3, majorType: 4, type: 'Array', parent: '' }
 * // ]
 *
 * // From Uint8Array
 * const { value, sourceMap } = decodeWithSourceMap(new Uint8Array([0xd8, 0x79, 0x80]))
 * ```
 */
export function decodeWithSourceMap(input: string | Uint8Array, options?: ParseOptions): ParseResultWithMap {
  const { parseWithSourceMap } = useCborParser()
  return parseWithSourceMap(input, options)
}

/**
 * Encode JavaScript value to CBOR
 *
 * Automatically detects value type and uses appropriate CBOR encoding.
 * Supports: numbers, bigints, strings, booleans, null, undefined, Uint8Arrays, arrays, objects, and tagged values.
 *
 * @param value - JavaScript value to encode
 * @param options - Optional encoder configuration
 * @returns CBOR bytes and hex string
 *
 * @throws {Error} If value type is unsupported or encoding fails
 *
 * @remarks
 * Plain objects use `Object.entries()`, so all keys become **text strings** and
 * integer-like keys (`"0"`, `"1"`, …) are reordered by the JS engine's
 * integer-index property rule. For integer keys or guaranteed ordering (e.g.
 * Cardano transaction bodies), pass a `Map` instead of a plain object.
 *
 * Canonical mode (`{ canonical: true }`) sorts map keys **length-first** by
 * default (Cardano CIP-21 / RFC 7049 §3.9). Pass `{ mapKeyOrder: 'bytewise' }`
 * for RFC 8949 §4.2.1 core deterministic ordering.
 *
 * @example
 * ```typescript
 * // Encode number
 * encode(100)  // { hex: "1864", bytes: Uint8Array[0x18, 0x64] }
 *
 * // Encode string
 * encode("IETF")  // { hex: "6449455446", bytes: ... }
 *
 * // Encode array
 * encode([1, 2, 3])  // { hex: "83010203", bytes: ... }
 *
 * // Encode map (canonical - sorted keys)
 * encode({ z: 1, a: 2 }, { canonical: true })
 * // Keys will be sorted: { a: 2, z: 1 }
 *
 * // Encode tagged value
 * encode({ tag: 121, value: [] })  // { hex: "d87980", bytes: ... }
 * ```
 */
export function encode(value: EncodableValue, options?: Partial<EncodeOptions>): EncodeResult {
  const { encode: encodeValue } = useCborEncoder(options)
  return encodeValue(value)
}

/**
 * Encode JavaScript value to CBOR hex string
 *
 * Convenience function that returns only the hex string (not the bytes).
 *
 * @param value - JavaScript value to encode
 * @param options - Optional encoder configuration
 * @returns CBOR hex string
 *
 * @example
 * ```typescript
 * encodeToHex(100)  // "1864"
 * encodeToHex([1, 2, 3])  // "83010203"
 * encodeToHex({ a: 1 }, { canonical: true })  // "a16161 01"
 * ```
 */
export function encodeToHex(value: EncodableValue, options?: Partial<EncodeOptions>): string {
  const { encodeToHex: encodeValueToHex } = useCborEncoder(options)
  return encodeValueToHex(value)
}

/**
 * Encode JavaScript value to CBOR bytes
 *
 * Convenience function that returns only the bytes (not the hex string).
 *
 * @param value - JavaScript value to encode
 * @param options - Optional encoder configuration
 * @returns CBOR bytes as Uint8Array
 *
 * @example
 * ```typescript
 * const bytes = encodeToBytes(100)  // Uint8Array[0x18, 0x64]
 * const bytes = encodeToBytes([1, 2, 3])  // Uint8Array[0x83, 0x01, 0x02, 0x03]
 * ```
 */
export function encodeToBytes(value: EncodableValue, options?: Partial<EncodeOptions>): Uint8Array {
  const { encodeToBytes: encodeValueToBytes } = useCborEncoder(options)
  return encodeValueToBytes(value)
}

/**
 * Encode multiple values as CBOR sequence
 *
 * Creates a CBOR sequence (RFC 8742) by concatenating multiple encoded values.
 * Useful for streaming or batch encoding.
 *
 * @param values - Array of values to encode
 * @param options - Optional encoder configuration
 * @returns Concatenated CBOR bytes and hex string
 *
 * @example
 * ```typescript
 * encodeSequence([1, "hello", [2, 3]])
 * // Returns concatenated encoding: 0x01 + 0x6568656c6c6f + 0x820203
 * ```
 *
 * @see {@link https://datatracker.ietf.org/doc/html/rfc8742 | RFC 8742 - CBOR Sequences}
 */
export function encodeSequence(values: EncodableValue[], options?: Partial<EncodeOptions>): EncodeResult {
  const { encodeSequence: encodeSeq } = useCborEncoder(options)
  return encodeSeq(values)
}

/**
 * Class-based CBOR decoder
 *
 * Provides an object-oriented interface for CBOR decoding.
 * Useful when you need to maintain decoder state or configuration.
 *
 * @example
 * ```typescript
 * const decoder = new CborDecoder({ strict: true })
 *
 * const result1 = decoder.decode('1864')
 * const result2 = decoder.decode('6449455446')
 *
 * const withMap = decoder.decodeWithSourceMap('d87980')
 * ```
 */
export class CborDecoder {
  private options: ParseOptions

  /**
   * Create a new CBOR decoder
   *
   * @param options - Parser configuration
   */
  constructor(options?: ParseOptions) {
    this.options = options || {}
  }

  /**
   * Decode CBOR data
   *
   * @param input - CBOR data as hex string or Uint8Array
   * @returns Decoded value and byte count
   */
  decode(input: string | Uint8Array): ParseResult {
    return decode(input, this.options)
  }

  /**
   * Decode CBOR data with source map
   *
   * @param input - CBOR data as hex string or Uint8Array
   * @returns Decoded value, byte count, and source map
   */
  decodeWithSourceMap(input: string | Uint8Array): ParseResultWithMap {
    return decodeWithSourceMap(input, this.options)
  }
}

/**
 * Class-based CBOR encoder
 *
 * Provides an object-oriented interface for CBOR encoding.
 * Useful when you need to maintain encoder state or configuration.
 *
 * @example
 * ```typescript
 * const encoder = new CborEncoder({ canonical: true })
 *
 * const result1 = encoder.encode(100)
 * const result2 = encoder.encode([1, 2, 3])
 *
 * const hex = encoder.encodeToHex({ a: 1 })  // Keys will be sorted
 * ```
 */
export class CborEncoder {
  private options: Partial<EncodeOptions>

  /**
   * Create a new CBOR encoder
   *
   * @param options - Encoder configuration
   */
  constructor(options?: Partial<EncodeOptions>) {
    this.options = options || {}
  }

  /**
   * Encode value to CBOR
   *
   * @param value - JavaScript value to encode
   * @returns CBOR bytes and hex string
   */
  encode(value: EncodableValue): EncodeResult {
    return encode(value, this.options)
  }

  /**
   * Encode value to CBOR hex string
   *
   * @param value - JavaScript value to encode
   * @returns CBOR hex string
   */
  encodeToHex(value: EncodableValue): string {
    return encodeToHex(value, this.options)
  }

  /**
   * Encode value to CBOR bytes
   *
   * @param value - JavaScript value to encode
   * @returns CBOR bytes
   */
  encodeToBytes(value: EncodableValue): Uint8Array {
    return encodeToBytes(value, this.options)
  }

  /**
   * Encode multiple values as CBOR sequence
   *
   * @param values - Array of values to encode
   * @returns Concatenated CBOR encoding
   */
  encodeSequence(values: EncodableValue[]): EncodeResult {
    return encodeSequence(values, this.options)
  }
}

// Import diagnostic notation utilities
import { useCborDiagnostic } from './parser/composables/useCborDiagnostic'
import type { DiagnosticOptions } from './parser/composables/useCborDiagnostic'

/**
 * Convert a JavaScript value to RFC 8949 diagnostic notation
 *
 * Diagnostic notation is a human-readable representation of CBOR data
 * as defined in RFC 8949 Appendix B.
 *
 * @param value - JavaScript value to convert
 * @param options - Optional formatting options
 * @returns Diagnostic notation string
 *
 * @example
 * ```typescript
 * toDiagnostic(100)                    // "100"
 * toDiagnostic(new Uint8Array([1,2]))  // "h'0102'"
 * toDiagnostic([1, 2, 3])              // "[1, 2, 3]"
 * toDiagnostic({a: 1})                 // '{"a": 1}'
 * toDiagnostic({tag: 1, value: 123})   // "1(123)"
 *
 * // Pretty print
 * toDiagnostic([1, 2], { pretty: true })
 * // "[\n  1,\n  2\n]"
 *
 * // Indefinite length
 * toDiagnostic([1, 2], { indefinite: true })
 * // "[_ 1, 2]"
 * ```
 */
export function toDiagnostic(value: unknown, options?: DiagnosticOptions): string {
  const { toDiagnostic: convert } = useCborDiagnostic()
  return convert(value, options)
}

/**
 * Decode CBOR and return diagnostic notation
 *
 * Combines decoding and diagnostic conversion in one step.
 *
 * With `showOffsets: true`, decodes with a source map and annotates every
 * value with its byte span in the input, e.g. `[1, 2] /* 0-3 *​/`.
 *
 * @param hexString - CBOR data as hex string
 * @param options - Optional formatting options
 * @returns Diagnostic notation string
 *
 * @example
 * ```typescript
 * decodeToDiagnostic('1864')           // "100"
 * decodeToDiagnostic('83010203')       // "[1, 2, 3]"
 * decodeToDiagnostic('d87980')         // "121([])"
 * decodeToDiagnostic('8101', { showOffsets: true })  // "[1 /* 1-2 *​/] /* 0-2 *​/"
 * ```
 */
export function decodeToDiagnostic(hexString: string, options?: DiagnosticOptions): string {
  return nodeToDiagnostic(decodeLossless(hexString).node, options)
}

/**
 * Parse RFC 8949 §8 diagnostic notation back to a CBOR value
 *
 * Inverse of {@link toDiagnostic}. Supports integers (incl. bigints), floats
 * (incl. Infinity/-Infinity/NaN and `_N` width suffixes), strings with
 * escapes, h'…' and b64'…' byte strings, arrays, maps (returned as `Map`),
 * tagged values `n(…)`, `simple(n)`, `true`/`false`/`null`/`undefined`, and
 * indefinite-length forms (`[_ …]`, `{_ …}`, `(_ …)`).
 *
 * @param diagnostic - Diagnostic notation string
 * @returns Parsed CBOR value
 * @throws {Error} On malformed diagnostic notation
 *
 * @example
 * ```typescript
 * fromDiagnostic('100')              // 100
 * fromDiagnostic("h'0102'")          // Uint8Array [1, 2]
 * fromDiagnostic('[1, 2, 3]')        // [1, 2, 3]
 * fromDiagnostic('{"a": 1}')         // Map { "a" => 1 }
 * fromDiagnostic('121([])')          // { tag: 121, value: [] }
 * fromDiagnostic('18446744073709551616')  // 18446744073709551616n
 * ```
 */
export function fromDiagnostic(diagnostic: string, options?: { preserveFloatType?: boolean; maxDepth?: number }): unknown {
  const { fromDiagnostic: parse } = useCborDiagnostic()
  return parse(diagnostic, options)
}

/**
 * Encode a value as self-described CBOR (RFC 8949 §3.4.6)
 *
 * Wraps the encoded output in tag 55799, so the byte stream starts with the
 * magic bytes `d9d9f7` which unambiguously identify it as CBOR.
 *
 * Use `decode(hex, { unwrapSelfDescribed: true })` to transparently remove
 * the wrapper when decoding.
 *
 * @param value - JavaScript value to encode
 * @param options - Optional encoder configuration
 * @returns CBOR bytes and hex string (starting with d9d9f7)
 *
 * @example
 * ```typescript
 * encodeSelfDescribed(100)  // { hex: "d9d9f71864", bytes: ... }
 * decode('d9d9f71864', { unwrapSelfDescribed: true })  // { value: 100, ... }
 * ```
 */
export function encodeSelfDescribed(value: EncodableValue, options?: Partial<EncodeOptions>): EncodeResult {
  return encode(value, { ...options, selfDescribed: true })
}

export { decodeLossless, encodeLossless, cborSemanticEqual, nodeToDiagnostic, nodeToCborJson, valueToCborJson, cborJsonToValue } from './parser/lossless'
export type { CborJson } from './parser/lossless'
export type { CborNode } from './parser/scanner'
export type { CborFloat } from './parser/types'

export { getTagDefinition, TAG_DEFINITIONS, TAG_REGISTRY_UPDATED } from './parser/registry'
export type { TagDefinition } from './parser/registry'

export { typedArrayView, decodeObjectIdentifier, validateRegisteredTag } from './parser/extensions'

export { ALL_ENTRIES_SYMBOL, INDEFINITE_SYMBOL } from './parser/types'
export { decodeIpAddress, formatIpAddress } from './parser/ip'
export type { CborIpAddress } from './parser/ip'
export { decodeExtendedTime } from './parser/time'
export type { ExtendedTime, ExtendedPeriod, ExactTimeSeconds } from './parser/time'
export { createSequenceDecoder, decodeSequenceStream } from './parser/stream'
export type { SequenceStreamOptions, StreamItem } from './parser/stream'
export { verifyCoseSign1, verifyCoseSign, verifyCoseMac0, importCoseKey } from './cose'
export type { CoseSignatureAlgorithm, CoseVerificationKey, CoseVerifyOptions, CoseVerification, CoseMacOptions, CoseMacAlgorithm } from './cose'
