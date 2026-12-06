import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import ArrowIcon from './ArrowIcon'
import WorkSceneMedia from './WorkSceneMedia'
import WorkDetailContent from './WorkDetailContent'
import type { WorkItem } from './data/work'
import { galleryDetailHref, galleryFilters as filters, galleryReturnKey as returnKey, legacyGalleryFilter, parseGalleryFilter, type GalleryFilter as Filter } from './galleryNavigation'
import { cancelFloatingScroll, floatTo, setFramingOrigin } from './motion'
import './Gallery.css'

const categoryOrder = ['Experience', 'Freelance', 'Projects', 'Community & extracurricular']
const categoryFilters = {
  Experience: 'experience',
  Freelance: 'freelance',
  Projects: 'extracurricular',
  'Community & extracurricular': 'extracurricular',
} satisfies Record<WorkItem['category'], Filter>

type GalleryOrigin = { slug: string; scrollY: number }

function readReturnPosition(): { slug: string; filter: Filter } | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(returnKey) || 'null')
    const filter = parseGalleryFilter(saved?.filter)
    if (typeof saved?.slug === 'string' && filter) return { slug: saved.slug, filter }
  } catch { /* Navigation also works without session storage. */ }
}

function initialFilter(): Filter {
  const filter = parseGalleryFilter(new URLSearchParams(location.search).get('category'))
  if (filter) return filter
  const legacy = legacyGalleryFilter(location.pathname)
  if (legacy) return legacy
  return location.pathname === '/index' && !location.hash ? readReturnPosition()?.filter || 'all' : 'all'
}

function scrollToGalleryTarget(target: string) {
  const destination = document.getElementById(target) || document.getElementById('work-gallery')
  destination?.scrollIntoView({ behavior: 'instant' })
  if (target.startsWith('item-')) destination?.querySelector<HTMLAnchorElement>('.gallery-tile-link')?.focus({ preventScroll: true })
}

function GalleryTileMedia({ item }: { item: WorkItem }) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [nearViewport, setNearViewport] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const image = item.galleryPreviewImage || item.previewImage || item.image

  useEffect(() => {
    const frame = frameRef.current
    if (!frame || !item.previewUrl) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setNearViewport(true)
      observer.disconnect()
    }, { rootMargin: '120px' })
    observer.observe(frame)
    return () => observer.disconnect()
  }, [item.previewUrl])

  return <div className="gallery-tile-media" aria-hidden="true" inert>
    <img className="gallery-tile-bleed" src={image} alt="" loading="lazy" decoding="async" />
    <div className="gallery-tile-frame" ref={frameRef}>
      <img src={image} alt="" loading="lazy" decoding="async" />
      {nearViewport && item.previewUrl && <iframe
        className={`gallery-tile-preview ${loaded ? 'is-loaded' : ''}`}
        src={item.previewUrl}
        title={`${item.title} preview`}
        sandbox="allow-scripts allow-same-origin"
        referrerPolicy="no-referrer"
        tabIndex={-1}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(false)}
      />}
    </div>
  </div>
}

export default function WorkShowcase({ items, intro }: { items: readonly WorkItem[]; intro: ReactNode }) {
  const [filter, setFilter] = useState<Filter>(initialFilter)
  const [expandedSlug, setExpandedSlug] = useState<string>(() => history.state?.expandedWork || '')
  const exhibitionRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLElement>(null)
  const toolbarStartRef = useRef<HTMLSpanElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const originRef = useRef<GalleryOrigin | undefined>(undefined)
  const closingRef = useRef(false)
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressSwipeClick = useRef(false)
  const ordered = [...items].sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category))
  const visible = ordered.filter(item => filter === 'all' || categoryFilters[item.category] === filter)
  const expandedIndex = visible.findIndex(item => item.slug === expandedSlug)
  const expandedItem = visible[expandedIndex]

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current
    const toolbarStart = toolbarStartRef.current
    const exhibition = exhibitionRef.current
    if (!toolbar || !toolbarStart || !exhibition) return
    const updateHeight = () => exhibition.style.setProperty('--gallery-toolbar-height', `${toolbar.offsetHeight}px`)
    updateHeight()
    const sizeObserver = new ResizeObserver(updateHeight)
    sizeObserver.observe(toolbar)
    const scrollObserver = new IntersectionObserver(([entry]) => {
      toolbar.toggleAttribute('data-stuck', entry.boundingClientRect.bottom < 0)
    })
    scrollObserver.observe(toolbarStart)
    return () => {
      sizeObserver.disconnect()
      scrollObserver.disconnect()
    }
  }, [])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (expandedItem) {
      if (!dialog.open) {
        dialog.showModal()
        closeRef.current?.focus({ preventScroll: true })
      }
      dialog.scrollTo({ top: 0, behavior: 'instant' })
    } else if (dialog.open) {
      dialog.close()
      delete dialog.dataset.framed
      if (originRef.current) {
        const { slug, scrollY } = originRef.current
        originRef.current = undefined
        const frame = requestAnimationFrame(() => {
          document.getElementById(`item-${slug}`)?.querySelector<HTMLAnchorElement>('.gallery-tile-link')?.focus({ preventScroll: true })
          window.scrollTo({ top: scrollY, behavior: 'instant' })
        })
        return () => cancelAnimationFrame(frame)
      }
    }
  }, [expandedItem])

  useEffect(() => {
    document.title = 'Ali Hamoudi — Software engineer'
    const filter = initialFilter()
    const saved = readReturnPosition()
    if (legacyGalleryFilter(location.pathname) || location.pathname === '/index') {
      const returning = location.pathname === '/index' && !location.search && !location.hash
      const url = new URL(location.href)
      url.pathname = '/'
      if (filter !== 'all') url.searchParams.set('category', filter)
      if (!url.hash) url.hash = returning && saved?.filter === filter ? `item-${saved.slug}` : 'work-gallery'
      history.replaceState(history.state, '', url)
    }

    const target = location.hash.slice(1) || (location.search ? 'work-gallery' : 'overview')
    originRef.current = history.state?.galleryOrigin
    let frame = requestAnimationFrame(() => {
      if (originRef.current) window.scrollTo({ top: originRef.current.scrollY, behavior: 'instant' })
      else scrollToGalleryTarget(target)
    })
    const sync = () => {
      cancelAnimationFrame(frame)
      cancelFloatingScroll()
      closingRef.current = false
      const slug = history.state?.expandedWork || ''
      const wasOpen = dialogRef.current?.open
      setFilter(initialFilter())
      setExpandedSlug(slug)
      if (slug) originRef.current = history.state?.galleryOrigin
      else if (!wasOpen) frame = requestAnimationFrame(() => scrollToGalleryTarget(location.hash.slice(1) || 'overview'))
    }
    window.addEventListener('popstate', sync)
    return () => {
      cancelAnimationFrame(frame)
      cancelFloatingScroll()
      window.removeEventListener('popstate', sync)
    }
  }, [])

  function openDetails(event: MouseEvent<HTMLAnchorElement>, item: WorkItem) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    cancelFloatingScroll()
    const dialog = dialogRef.current
    if (!dialog) return
    event.currentTarget.focus({ preventScroll: true })
    const frame = event.currentTarget.closest('.gallery-tile')?.querySelector('.gallery-tile-frame') || event.currentTarget
    setFramingOrigin(dialog, frame.getBoundingClientRect())
    dialog.dataset.framed = ''
    const origin = { slug: item.slug, scrollY: window.scrollY }
    originRef.current = origin
    try { sessionStorage.setItem(returnKey, JSON.stringify({ slug: item.slug, filter })) } catch { /* Optional. */ }
    history.pushState({ expandedWork: item.slug, galleryOrigin: origin }, '')
    setExpandedSlug(item.slug)
  }

  function closeDetails() {
    if (closingRef.current) return
    if (history.state?.galleryOrigin) {
      closingRef.current = true
      history.back()
    } else {
      history.replaceState(null, '')
      setExpandedSlug('')
    }
  }

  function moveDetails(offset: number) {
    const next = visible[expandedIndex + offset]
    if (!next || closingRef.current) return
    delete dialogRef.current?.dataset.framed
    history.replaceState({ ...history.state, expandedWork: next.slug }, '')
    setExpandedSlug(next.slug)
  }

  function handleDetailKeys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      moveDetails(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  function startSwipe(event: PointerEvent<HTMLDialogElement>) {
    suppressSwipeClick.current = false
    swipeStart.current = event.pointerType === 'touch' && event.isPrimary
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : null
  }

  function endSwipe(event: PointerEvent<HTMLDialogElement>) {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    suppressSwipeClick.current = true
    moveDetails(dx < 0 ? 1 : -1)
  }

  function changeFilter(next: Filter) {
    if (next === filter) return
    setFilter(next)
    const url = new URL(location.href)
    if (!/^\/admin\/?$/.test(url.pathname)) url.pathname = '/'
    if (next === 'all') url.searchParams.delete('category')
    else url.searchParams.set('category', next)
    url.hash = 'work-gallery'
    history.pushState(null, '', url)
    requestAnimationFrame(() => {
      const gallery = document.getElementById('work-gallery')
      if (gallery) floatTo(gallery)
    })
  }

  return <div className="gallery-exhibition" ref={exhibitionRef}>
    <div className="gallery-backdrop" aria-hidden="true">
      <img src="/images/hero-flower.png" alt="" />
    </div>
    {intro}
    <section className="gallery-reel" id="work-gallery" aria-labelledby="gallery-title">
      <span className="gallery-toolbar-start" ref={toolbarStartRef} aria-hidden="true" />
      <header className="gallery-toolbar" ref={toolbarRef}>
        <h2 id="gallery-title">selected work</h2>
        <div className="gallery-filters" role="group" aria-label="Filter selected work">
          {filters.map(entry => <button key={entry.id} type="button" aria-pressed={filter === entry.id} aria-controls="gallery-items" onClick={() => changeFilter(entry.id)}>{entry.label}</button>)}
        </div>
        <a className="gallery-home-link" href="#overview">home</a>
        <span className="visually-hidden" role="status">{filters.find(entry => entry.id === filter)?.label}: {visible.length} items</span>
      </header>
      <ul className="gallery-items" id="gallery-items" key={filter} role="list">
        {visible.map(item => {
          const subtitle = item.gallerySubtitle || item.role
          return <li id={`item-${item.slug}`} className="gallery-tile" key={item.slug}>
            <GalleryTileMedia item={item} />
            <a className="gallery-tile-link" href={galleryDetailHref(item.slug, filter)} aria-haspopup="dialog" onClick={event => openDetails(event, item)}>
              <span className="gallery-tile-title">{item.galleryTitle || item.title}</span>
              {subtitle && <span className="gallery-tile-subtitle">{subtitle}</span>}
            </a>
          </li>
        })}
      </ul>
    </section>
    <footer className="gallery-outro"><a href="/start-project">Start a project</a><a href="#overview">Back to top</a></footer>
    <dialog
      className="gallery-dialog"
      ref={dialogRef}
      aria-labelledby="gallery-detail-title"
      onKeyDown={handleDetailKeys}
      onPointerDown={startSwipe}
      onPointerUp={endSwipe}
      onPointerCancel={() => { swipeStart.current = null }}
      onClickCapture={event => {
        if (suppressSwipeClick.current && event.detail > 0) {
          suppressSwipeClick.current = false
          event.preventDefault()
          event.stopPropagation()
        }
      }}
      onCancel={event => {
        event.preventDefault()
        closeDetails()
      }}
    >
      {expandedItem && <>
        <header className="gallery-detail-nav">
          <button type="button" className="gallery-detail-close" ref={closeRef} onClick={closeDetails}>
            <span aria-hidden="true">×</span><span>Back to gallery</span>
          </button>
          <span className="visually-hidden" role="status">{expandedItem.galleryTitle || expandedItem.title}</span>
        </header>
        <article className={`work-detail work-detail-${expandedItem.slug} gallery-expanded`} aria-labelledby="gallery-detail-title">
          <nav className="gallery-detail-steps" aria-label="Browse projects">
            <button type="button" className="gallery-detail-previous" aria-label="Previous work" aria-disabled={expandedIndex === 0} onClick={() => moveDetails(-1)}><ArrowIcon direction="left" /></button>
            <button type="button" className="gallery-detail-next" aria-label="Next work" aria-disabled={expandedIndex === visible.length - 1} onClick={() => moveDetails(1)}><ArrowIcon direction="right" /></button>
          </nav>
          <Fragment key={expandedItem.slug}>
            <WorkSceneMedia item={expandedItem} />
            <WorkDetailContent item={expandedItem} index={expandedIndex} total={visible.length} inGallery />
          </Fragment>
        </article>
      </>}
    </dialog>
  </div>
}
