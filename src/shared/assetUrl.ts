/**
 * Resolves a static asset path in `public/` against Vite's configured `BASE_URL`
 * so assets load identically at `/` locally and `/oshkosh-gtr/` on GitHub Pages.
 */
export function assetUrl(path: string, baseOverride?: string): string {
  const rawBase =
    baseOverride ??
    ((typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
      '/');
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}
