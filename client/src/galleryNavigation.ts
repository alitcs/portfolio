import { workItems, type WorkItem } from './data/work'

export const galleryFilters = [
  { id: 'experience', label: 'Experience' },
  { id: 'freelance', label: 'Client work' },
  { id: 'extracurricular', label: 'Extracurricular' },
] as const

export type GalleryFilter = typeof galleryFilters[number]['id']
export const categoryFilters = {
  Experience: 'experience',
  Freelance: 'freelance',
  Projects: 'extracurricular',
  'Community & extracurricular': 'extracurricular',
} satisfies Record<WorkItem['category'], GalleryFilter>
export const galleryReturnKey = 'portfolio-work-return'

export function parseGalleryFilter(value: unknown): GalleryFilter | undefined {
  if (value === 'projects' || value === 'community') return 'extracurricular'
  return galleryFilters.find(filter => filter.id === value)?.id
}

export function legacyGalleryFilter(pathname: string): GalleryFilter | undefined {
  return parseGalleryFilter(pathname.replace(/^\/+|\/+$/g, ''))
}

export function galleryHref(filter: GalleryFilter = 'experience', section = 'work-gallery') {
  return `/?category=${filter}#${section}`
}

export function galleryReturnHref(slug: string) {
  const category = parseGalleryFilter(new URLSearchParams(location.search).get('category'))
  if (category) {
    return galleryHref(category, `item-${slug}`)
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem(galleryReturnKey) || 'null')
    const filter = parseGalleryFilter(saved?.filter)
    if (saved?.slug === slug && filter) {
      return galleryHref(filter, `item-${slug}`)
    }
  } catch { /* Direct links also work when session storage is unavailable. */ }
  const item = workItems.find(item => item.slug === slug)
  return galleryHref(item ? categoryFilters[item.category] : 'experience', `item-${slug}`)
}

export function galleryDetailHref(slug: string, filter: GalleryFilter) {
  return `/work/${slug}?category=${filter}`
}
