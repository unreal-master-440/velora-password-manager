export type Options = { length: number; upper: boolean; digits: boolean; special: boolean }
const random = (limit: number) => {
  // Rejection sampling keeps indexes uniform even when limit does not divide 2^32.
  const cutoff = 2 ** 32 - (2 ** 32 % limit)
  const n = new Uint32Array(1)
  do {
    crypto.getRandomValues(n)
  } while (n[0] >= cutoff)
  return n[0] % limit
}
export function generate({ length, upper, digits, special }: Options) {
  const groups = ['abcdefghijklmnopqrstuvwxyz']
  if (upper) groups.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
  if (digits) groups.push('0123456789')
  if (special) groups.push('!@#$%^&*()-_=+[]{}:;,.?~')
  const chars = groups.join('')
  let result: string
  do {
    result = Array.from({ length }, () => chars[random(chars.length)]).join('')
  } while (!groups.every((g) => [...result].some((ch) => g.includes(ch))))
  return result
}
