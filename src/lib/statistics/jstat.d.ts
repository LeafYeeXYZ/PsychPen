declare module 'jstat-esm' {
  interface Quantile {
    sample(df: number): number
    inv(p: number, df: number): number
  }
  interface QuantilePair {
    sample(df1: number, df2: number): number
    inv(p: number, df1: number, df2: number): number
  }
  export const chisquare: Quantile
  export const studentt: Quantile
  export const centralF: QuantilePair
  export const tukey: QuantilePair & { cdf(q: number, groups: number, df: number): number }
}
