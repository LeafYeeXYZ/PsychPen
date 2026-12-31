import { upperRegGamma } from './utils.ts'

// Wichura, M. J. (1988). Algorithm AS 241: The Percentage Points of the Normal
// Distribution. Applied Statistics, 37, 477–484. https://doi.org/10.2307/2347330
// PPND16 coefficients are in ascending order of power.
const central = [
  [
    3.3871328727963665, 133.14166789178438, 1971.5909503065513, 13731.69376550946,
    45921.95393154987, 67265.7709270087, 33430.57558358813, 2509.0809287301227,
  ],
  [
    1, 42.31333070160091, 687.1870074920579, 5394.196021424751, 21213.794301586597,
    39307.89580009271, 28729.08573572194, 5226.495278852855,
  ],
]
const intermediate = [
  [
    1.4234371107496837, 4.630337846156546, 5.769497221460691, 3.6478483247632045,
    1.2704582524523684, 0.2417807251774506, 0.022723844989269184, 0.0007745450142783414,
  ],
  [
    1, 2.053191626637759, 1.6763848301838038, 0.6897673349851001, 0.14810397642748008,
    0.015198666563616457, 0.0005475938084995345, 1.0507500716444169e-9,
  ],
]
const extreme = [
  [
    6.657904643501104, 5.463784911164114, 1.7848265399172913, 0.2965605718285049,
    0.026532189526576124, 0.0012426609473880784, 0.000027115555687434876, 2.0103343992922881e-7,
  ],
  [
    1, 0.5998322065558879, 0.1369298809227358, 0.014875361290850615, 0.0007868691311456133,
    0.000018463183175100545, 1.421511758316446e-7, 2.0442631033899397e-15,
  ],
]
// Adjacent SIMD lanes evaluate the numerator and denominator in random.c.
export const normalCoefficients = [central, intermediate, extreme].flatMap(([a, b]) =>
  a.flatMap((v, i) => [v, b[i]]),
)

function rational(x: number, coefficients: number[][]) {
  const a = coefficients[0],
    b = coefficients[1]
  const num =
    ((((((a[7] * x + a[6]) * x + a[5]) * x + a[4]) * x + a[3]) * x + a[2]) * x + a[1]) * x + a[0]
  const den =
    ((((((b[7] * x + b[6]) * x + b[5]) * x + b[4]) * x + b[3]) * x + b[2]) * x + b[1]) * x + b[0]
  return num / den
}

/**
 * Return the standard normal quantile. The endpoints give negative and positive infinity, respectively.
 *
 * 返回标准正态分位数。两个端点分别对应负无穷和正无穷。
 *
 * @param p - Lower-tail probability in [0, 1].
 *
 * 左尾概率，取值范围为 [0, 1]。
 */
export function p2z(p: number): number {
  const q = p - 0.5
  if (Math.abs(q) <= 0.425) return q * rational(0.180625 - q * q, central)
  return tailQuantile(p, q)
}

function tailQuantile(p: number, q: number) {
  if (p < 0 || p > 1) {
    throw new Error('p must be between 0 and 1')
  }
  if (p === 0) {
    return Number.NEGATIVE_INFINITY
  }
  if (p === 1) {
    return Number.POSITIVE_INFINITY
  }
  // Work with the smaller tail to avoid loss of precision near a CDF of 1.
  const logTail = Math.log(q < 0 ? p : 1 - p)
  const r = Math.sqrt(-logTail)
  let z = r <= 5 ? rational(r - 1.6, intermediate) : rational(r - 5, extreme)
  if (r > 25) {
    // For subnormal tails, apply a Newton correction in log space using the Mills ratio.
    let fraction = 0
    for (let i = 8; i >= 1; i--) fraction = i / (z + fraction)
    const hazard = z + fraction
    z -= (0.5 * z * z + Math.log(hazard * Math.sqrt(2 * Math.PI)) + logTail) / hazard
  }
  return q < 0 ? -z : z
}

/**
 * Returns the standard normal CDF at `z`.
 *
 * 返回标准正态分布在 `z` 处的累积概率。
 *
 * @param z - Signed distance from the mean in standard deviations.
 *
 * 以标准差为单位的离均差，低于均值时取负值。
 */
export function z2p(z: number): number {
  if (z === Number.POSITIVE_INFINITY) {
    return 1
  }
  if (z === Number.NEGATIVE_INFINITY) {
    return 0
  }
  const tail = upperRegGamma(0.5, (z * z) / 2) / 2
  return z < 0 ? tail : 1 - tail
}

/**
 * Draw one value from a normal distribution.
 *
 * 从正态分布中抽取一个随机数。
 *
 * @param mean - Population mean, defaulting to 0.
 *
 * 总体均值，默认为 0。
 *
 * @param std - Population SD, defaulting to 1. Negative inputs use their absolute value.
 *
 * 总体标准差，默认为 1。传入负数时取绝对值。
 */
export function randomNormal(mean = 0, std = 1): number {
  return mean + Math.abs(std) * p2z(Math.random() || Number.EPSILON)
}
