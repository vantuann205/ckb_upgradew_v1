import homeEn from './pages/home.json'
import homeVi from './pages/home.vi.json'
import siteEn from './site.json'
import siteVi from './site.vi.json'

export const isVietnamese = (pathname: string) => pathname === '/vi' || pathname.startsWith('/vi/')

function overlay<T>(base: T, translated: unknown): T {
  if (Array.isArray(base)) return base.map((item, index) => overlay(item, Array.isArray(translated) ? translated[index] : undefined)) as T
  if (base && typeof base === 'object') {
    const source = translated && typeof translated === 'object' ? translated as Record<string, unknown> : {}
    return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, overlay(value, source[key])])) as T
  }
  return (typeof base === 'string' && typeof translated === 'string' ? translated : base) as T
}

export const localizedHome = (pathname: string) => isVietnamese(pathname) ? overlay(homeEn, homeVi) : homeEn
export const localizedSite = (pathname: string) => isVietnamese(pathname) ? overlay(siteEn, siteVi) : siteEn
