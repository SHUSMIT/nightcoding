export function seed(index: number) {
  let i = (index + 1337) | 0
  return () => {
    i = (Math.imul(i, 1664525) + 1013904223) | 0
    return (i >>> 0) / 4294967296
  }
}
