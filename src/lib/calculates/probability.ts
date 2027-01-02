import type { distributionProbability, ProbabilityQuery } from 'psychpen/distributions'

type Region = ProbabilityQuery['region']
type Result = ReturnType<typeof distributionProbability>

export function format(x: number, digits = 8) {
  if (!Number.isFinite(x)) return x < 0 ? '−∞' : '+∞'
  if (x > 0 && x < 1 && Number(x.toPrecision(digits)) === 1) return String(x)
  return String(Number(x.toPrecision(digits)))
}

export function eventText({ lower, upper, probability }: Result, region: Region) {
  const same = lower !== upper && format(lower) === format(upper)
  const lo = same ? String(lower) : format(lower),
    hi = same ? String(upper) : format(upper)
  const event =
    region === 'left'
      ? 'X ≤ ' + hi
      : region === 'right'
        ? 'X ≥ ' + lo
        : region === 'inside'
          ? lo + ' ≤ X ≤ ' + hi
          : 'X < ' + lo + ' ∪ X > ' + hi
  return 'P(' + event + ') = ' + format(probability)
}
