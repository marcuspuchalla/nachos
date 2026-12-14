/** RFC 3986 generic URI grammar. No scheme-specific normalization or I/O. */
const invalidEscape = /%(?![\da-fA-F]{2})/
const component = /^[a-zA-Z0-9._~!$&'()*+,;=%-]*$/

function ipLiteral(host: string): boolean {
  if (/^v[\da-f]+\.[a-z0-9._~!$&'()*+,;=:-]+$/i.test(host)) return true
  if (host.includes('.')) {
    const colon = host.lastIndexOf(':')
    if (colon < 0) return false
    const octets = host.slice(colon + 1).split('.')
    if (octets.length !== 4 || octets.some(n => !/^(?:0|[1-9]\d{0,2})$/.test(n) || +n > 255)) return false
    host = host.slice(0, colon + 1) + '0:0'
  }
  const halves = host.split('::')
  if (halves.length > 2) return false
  let groups = 0
  for (const half of halves) {
    if (!half) continue
    for (const group of half.split(':')) {
      if (!/^[\da-f]{1,4}$/i.test(group)) return false
      groups++
    }
  }
  return halves.length === 2 ? groups < 8 : groups === 8
}

function authority(value: string): boolean {
  const at = value.indexOf('@')
  if (at >= 0 && !component.test(value.slice(0, at).replace(/:/g, ''))) return false
  const hostPort = value.slice(at + 1)
  if (hostPort.startsWith('[')) {
    const end = hostPort.indexOf(']')
    return end > 0 && /^(?::\d*)?$/.test(hostPort.slice(end + 1)) && ipLiteral(hostPort.slice(1, end))
  }
  const colon = hostPort.indexOf(':')
  return colon < 0 ? component.test(hostPort)
    : component.test(hostPort.slice(0, colon)) && /^\d*$/.test(hostPort.slice(colon + 1))
}

export function isValidUri(uri: string): boolean {
  const scheme = /^[a-z][a-z0-9+.\-]*:/i.exec(uri)
  if (!scheme || invalidEscape.test(uri)) return false
  let rest = uri.slice(scheme[0].length)
  if (rest.startsWith('//')) {
    rest = rest.slice(2)
    const stop = rest.search(/[/?#]/)
    if (stop === -1) return authority(rest)
    if (!authority(rest.slice(0, stop))) return false
    rest = rest.slice(stop)
  }
  return rest.indexOf('#') === rest.lastIndexOf('#') && component.test(rest.replace(/[:@/?#]/g, ''))
}
