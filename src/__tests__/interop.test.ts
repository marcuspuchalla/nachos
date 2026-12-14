import { createHmac, webcrypto } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decode, encode, verifyCoseMac0 } from '../index'

const subtle = webcrypto.subtle as unknown as SubtleCrypto
const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'))
const cbor = (v: unknown) => encode(v as never).bytes

describe('registered and standard tag interoperability', () => {
  it('checks both wire types and positive denominators for IANA tag 30', () => {
    const checked = (hex: string) => decode('d81e'+hex, {validateRegisteredTags:true})
    for (const item of ['822002', '82c34101c24102', '820001', '9f0102ff']) expect(() => checked(item)).not.toThrow()
    for (const item of ['8101','820100','820120','82f93c0001','8201c240','8201c2420000','82c20102','8201c34101']) {
      expect(() => checked(item)).toThrow(/Tag 30/)
      expect(() => decode('d81e'+item)).not.toThrow()
    }
  })
  it('validates RFC 3986 generic URI components without host normalization', () => {
    const read = (str: string) => decode(cbor({tag:32,value:str}), {profile:'rfc8949'})
    for (const uri of ['urn:example:a','mailto:a@b','file:///abc','x://[v1.a:b]/','https://[::ffff:192.0.2.1]:80/a?b#c','x://a:b@host:80/%FF']) expect(() => read(uri)).not.toThrow()
    for (const uri of ['x:a b','x:%','x://[1::2::3]','x://[::ffff:300.2.3.4]','x://a@@host','x://host:port','x:a#b#c','x:ö','x:[a]','1:bad']) expect(() => read(uri)).toThrow(/URI/)
  })
})

describe('COSE_Mac0', () => {
  // https://github.com/cose-wg/Examples/blob/master/mac0-tests/HMac-01.json
  const secret = bytes('849B57219DAE48DE646D07DBB533566E976686457C1491BE3A76DCEA6C427188')
  const fixture = 'D18443A10105A054546869732069732074686520636F6E74656E742E5820A1A848D3471F9D61EE49018D244C824772F223AD4F935293F1789FC3A08D8C58'
  it('checks the COSE working group example and rejects wrong keys or algorithms', async () => {
    expect((await verifyCoseMac0(fixture, secret, {subtle})).verified).toBe(true)
    expect((await verifyCoseMac0(fixture, new Uint8Array(32), {subtle})).verified).toBe(false)
    await expect(verifyCoseMac0(fixture, secret, {subtle, algorithms:[6]})).rejects.toThrow(/disallowed/)
    await expect(verifyCoseMac0('d2'+fixture.slice(2), secret, {subtle})).rejects.toThrow(/tag/)
    await expect(verifyCoseMac0(fixture.replace('A10105','A10104'), secret, {subtle})).rejects.toThrow(/Unsupported/)
    await expect(verifyCoseMac0('8440a101054040', secret, {subtle})).rejects.toThrow(/out-of-band/)
    await expect(verifyCoseMac0('8443a10105a04040', secret, {subtle})).rejects.toThrow(/length/)
  })
  it.each([[5,256],[6,384],[7,512]])('checks detached HMAC %i and external data', async (alg, bits) => {
    const p = cbor(new Map([[1,alg]])), aad = bytes('0102'), payload = Buffer.from('payload')
    const data = cbor(['MAC0', p, aad, Uint8Array.from(payload)])
    const tag = new Uint8Array(createHmac('sha'+bits, secret).update(data).digest())
    const message = cbor([p, new Map(), null, tag])
    const key = await subtle.importKey('raw', secret, {name:'HMAC', hash:'SHA-'+bits}, false, ['verify'])
    const opts = {subtle, detachedPayload: payload, externalAAD: aad}
    expect((await verifyCoseMac0(message,key,opts)).verified).toBe(true)
    expect((await verifyCoseMac0(message,key,{...opts, externalAAD:bytes('00')})).verified).toBe(false)
    const pending = verifyCoseMac0(message,secret,opts)
    payload.fill(0)
    expect((await pending).verified).toBe(true)
    await expect(verifyCoseMac0(message,secret,{subtle})).rejects.toThrow(/required/)
  })
})
