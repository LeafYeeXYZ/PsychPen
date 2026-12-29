type Vector = ArrayLike<number>

// Subnormal sums of squares lose precision, so rescale before computing correlations.
export const MIN_NORMAL = 2 ** -1022

// Power-of-two scaling avoids extra rounding. NaN marks missing observations.
export function squareUnit(columns: readonly Vector[]) {
  let max = 0
  for (const column of columns) {
    for (let i = 0; i < column.length; i++) {
      const x = Math.abs(column[i])
      if (x > max) max = x
    }
  }
  return max ? 2 ** Math.min(1023, Math.floor(Math.log2(max))) : 1
}

// Pool the groups for centering while preserving the positions of missing observations.
function centeredGroups(columns: Float64Array[]) {
  let start = NaN,
    sum = 0,
    count = 0
  for (const column of columns) {
    for (let i = 0; i < column.length; i++) {
      const x = column[i]
      if (Number.isFinite(x)) {
        if (!count) start = x
        sum += x - start
        count++
      }
    }
  }
  const average = sum / count
  let ss = 0
  const centered = columns.map((column) => {
    const out = new Float64Array(column.length)
    for (let i = 0; i < column.length; i++) {
      const v = column[i] - start - average
      out[i] = v
      if (Number.isFinite(column[i])) ss += v * v
    }
    return out
  })
  return { centered, mean: start + average, variance: ss / count }
}

export function standardizedGroups(columns: Float64Array[]) {
  let moments = centeredGroups(columns)
  let unit = 1
  if (!(moments.variance >= MIN_NORMAL && Number.isFinite(moments.variance))) {
    unit = squareUnit(columns)
    if (unit !== 1) moments = centeredGroups(columns.map((col) => col.map((x) => x / unit)))
  }
  const { centered, mean, variance } = moments
  const sd = Math.sqrt(variance)
  if (!(sd * unit > 0 && Number.isFinite(sd * unit))) return
  for (const column of centered) {
    for (let i = 0; i < column.length; i++) column[i] /= sd
  }
  return { columns: centered, mean: mean * unit, sd: sd * unit }
}

export function scaleForCorrelation(values: Vector) {
  let size = 0
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (!Number.isFinite(v)) return
    size = Math.max(size, Math.abs(v - values[0]))
  }
  if (!size) return
  return Number.isFinite(size)
    ? Array.from(values, (v) => (v - values[0]) / size)
    : Array.from(values, (v) => v / Number.MAX_VALUE)
}

// Sum offsets in blocks to preserve small differences between large values.
export function meanOffset(values: Vector) {
  const origin = values[0]
  let sum = 0
  for (let start = 0; start < values.length; start += 128) {
    const end = Math.min(start + 128, values.length)
    let part = 0
    let i = start
    for (; i + 3 < end; i += 4) {
      const a = values[i] - origin,
        b = values[i + 1] - origin
      const c = values[i + 2] - origin,
        d = values[i + 3] - origin
      part += a + b + (c + d)
    }
    for (; i < end; i++) part += values[i] - origin
    sum += part
  }
  return sum / values.length
}

export function centeredSquares(values: Vector, origin: number, offset: number) {
  let squares = 0
  for (let start = 0; start < values.length; start += 128) {
    const end = Math.min(start + 128, values.length)
    let part = 0
    let i = start
    for (; i + 3 < end; i += 4) {
      const a = values[i] - origin - offset,
        b = values[i + 1] - origin - offset
      const c = values[i + 2] - origin - offset,
        d = values[i + 3] - origin - offset
      part += a * a + b * b + (c * c + d * d)
    }
    for (; i < end; i++) {
      const d = values[i] - origin - offset
      part += d * d
    }
    squares += part
  }
  return squares
}

export function columnStats(values: Vector) {
  const offset = meanOffset(values)
  const squares = centeredSquares(values, values[0], offset)
  return {
    mean: values[0] + offset,
    offset,
    squares,
    std: Math.sqrt(squares / (values.length - 1)),
  }
}

// A finite standard deviation can have an unrepresentable square. Restore its scale separately.
export function spread(values: Vector, sample = true, supplied?: number) {
  const df = values.length - Number(sample)
  const origin = supplied == null ? values[0] : 0
  let offset = supplied ?? meanOffset(values)
  let variance = centeredSquares(values, origin, offset) / df
  let sd = Math.sqrt(variance)
  if (df > 0 && !(variance >= MIN_NORMAL && Number.isFinite(variance))) {
    const unit = squareUnit(supplied == null ? [values] : [values, [supplied]])
    if (unit !== 1) {
      const scaled = Float64Array.from(values, (x) => x / unit)
      const center = supplied == null ? meanOffset(scaled) : supplied / unit
      const v = centeredSquares(scaled, origin / unit, center) / df
      offset = center * unit
      variance = v * unit * unit
      sd = Math.sqrt(v) * unit
    }
  }
  return { origin, offset, variance, sd }
}

// Standardized moments are scale invariant, so rescaling can recover from overflow or underflow.
export function standardizedMoment(
  values: Vector,
  order: 3 | 4,
  supplied?: number,
  rescale = true,
): number {
  const origin = supplied == null ? values[0] : 0
  const offset = supplied ?? meanOffset(values)
  let squares = 0,
    powers = 0
  for (let i = 0; i < values.length; i++) {
    const d = values[i] - origin - offset,
      sq = d * d
    squares += sq
    powers += sq * (order === 3 ? d : sq)
  }
  const second = squares / values.length
  const denominator = second * (order === 3 ? Math.sqrt(second) : second)
  if (
    rescale &&
    !(denominator >= MIN_NORMAL && Number.isFinite(denominator) && Number.isFinite(powers))
  ) {
    const unit = squareUnit(supplied == null ? [values] : [values, [supplied]])
    if (unit !== 1)
      return standardizedMoment(
        Float64Array.from(values, (x) => x / unit),
        order,
        supplied == null ? undefined : supplied / unit,
        false,
      )
  }
  return powers / values.length / denominator
}

export function centeredProduct(
  a: Vector,
  b: Vector,
  ax: number,
  bx: number,
  da: number,
  db: number,
) {
  let cross = 0
  for (let start = 0; start < a.length; start += 128) {
    const end = Math.min(start + 128, a.length)
    let part = 0
    let i = start
    for (; i + 3 < end; i += 4) {
      const p = (a[i] - ax - da) * (b[i] - bx - db),
        q = (a[i + 1] - ax - da) * (b[i + 1] - bx - db)
      const r = (a[i + 2] - ax - da) * (b[i + 2] - bx - db),
        s = (a[i + 3] - ax - da) * (b[i + 3] - bx - db)
      part += p + q + (r + s)
    }
    for (; i < end; i++) part += (a[i] - ax - da) * (b[i] - bx - db)
    cross += part
  }
  return cross
}
