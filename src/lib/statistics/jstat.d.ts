declare module 'jstat-esm' {
  export const studentt: { inv(p: number, df: number): number }
  export const tukey: {
    inv(p: number, groups: number, df: number): number
    cdf(q: number, groups: number, df: number): number
  }
}
