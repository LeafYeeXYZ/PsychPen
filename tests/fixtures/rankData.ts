export const rankData = Array.from({ length: 12 }, (_, i) => ({
  x: i < 6 ? i + 1 : i < 9 ? 4 : 6,
  g: i < 6 ? 'A' : 'B',
  g3: i % 3,
  a: i % 6,
  b: i % 3,
  c: i % 4,
}))
