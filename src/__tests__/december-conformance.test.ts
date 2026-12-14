import { describe, it, expect } from 'vitest'
import { decodeLossless, encodeLossless, getTagDefinition, TAG_DEFINITIONS, cborSemanticEqual, useCardanoCborDecoder } from '../index'

const registered = (hex: string) => decodeLossless(hex, { profile: 'rfc8949', validateRegisteredTags: true })

describe('December conformance review', () => {
  it('detaches lossless bytes from reusable Node buffers', () => {
    const buf = Buffer.from('420102', 'hex')
    const { node } = decodeLossless(buf)
    buf.fill(0)
    expect(encodeLossless(node).hex).toBe('420102')
  })
  it('does not impose the outer profile on tag 24 content', () => {
    for (const hex of ['d818421801', 'd818429fff', 'd81842c000', 'd81842' + '61ff'])
      expect(() => decodeLossless(hex, { profile: 'deterministic' })).not.toThrow()
    expect(() => registered('d818420102')).toThrow()
  })
  it('accepts empty and multi-item sequences, including split chunks', () => {
    for (const hex of ['d83f40','d83f420102','d83f5f4118412aff']) expect(() => registered(hex)).not.toThrow()
    for (const hex of ['d83f00','d83f420118','d83f41ff']) expect(() => registered(hex)).toThrow()
  })
  it('recognizes the RFC 9277 §2.3 sequence label', () => {
    expect(() => registered('d9d9f8da6374021243424f52')).not.toThrow()
    for (const hex of ['d9d9f843424f52','d9d9f8da6374021263424f52','d9d9f8da6374021243424f53'])
      expect(() => registered(hex)).toThrow()
  })
  it('requires padding for base64 but excludes it from base64url', () => {
    expect(() => registered('d822625951')).toThrow()
    expect(() => registered('d8226459513d3d')).not.toThrow()
    expect(() => registered('d821625951')).not.toThrow()
    expect(() => registered('d8216459513d3d')).toThrow()
  })
  it('preserves deep composite key distinctions without recursive JSON escaping', () => {
    const nested = '81'.repeat(70)
    const a = registered(nested + '01').node
    expect(cborSemanticEqual(a, registered(nested + '1801').node)).toBe(true)
    expect(cborSemanticEqual(a, registered(nested + 'f93c00').node)).toBe(false)
    expect(() => registered('a2' + nested + '0100' + nested + '180101')).toThrow(/Duplicate/)
  })
  it('only imports the tag registry and retains content constraints', () => {
    expect(getTagDefinition(0)?.content).toBe('text string')
    expect(getTagDefinition(33000)?.name).toContain('TLA+')
    expect(getTagDefinition(63)?.references.join()).toContain('rfc8742')
    const sorted = [...TAG_DEFINITIONS].sort((a,b) => Number(BigInt(a.start)-BigInt(b.start)))
    sorted.slice(1).forEach((def,i) => expect(BigInt(def.start) > BigInt(sorted[i]!.end)).toBe(true))
  })
  it('describes actual byte content and preserves duplicate map positions', () => {
    const hex = 'a2014201020103'
    const parsed = decodeLossless(hex, { dupMapKeyMode: 'allow' })
    const { sourceMap } = useCardanoCborDecoder().annotate(hex, parsed, parsed.node)
    expect(sourceMap.find(e => e.isContent)?.description).toContain('2 bytes')
    expect(sourceMap.at(-1)?.description).toContain('3')
  })
})
