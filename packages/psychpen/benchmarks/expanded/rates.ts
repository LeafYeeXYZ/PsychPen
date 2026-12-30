export function rates(groups: { total: number; passed: number[] }[], column: number) {
  const strict = groups.filter((g) => g.passed[column] === g.total).length
  const mean = groups.reduce((sum, g) => sum + g.passed[column] / g.total, 0) / groups.length
  return { strict, fraction: strict / groups.length, mean }
}
