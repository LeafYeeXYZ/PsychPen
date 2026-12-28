export function defaultOmega(p: number) {
  return p >= 6 ? 3 : p === 5 ? 2 : 1
}
export function possibleFactors(p: number) {
  return Array.from({ length: p }, (_, i) => i + 1).filter((k) => (p - k) ** 2 >= p + k)
}
