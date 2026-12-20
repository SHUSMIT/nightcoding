export function publicUrl(path: string) {
  const origin = import.meta.env.VITE_PUBLIC_ORIGIN || location.origin
  return new URL(path, origin).href
}
