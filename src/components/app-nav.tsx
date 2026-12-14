'use client'

/**
 * Uygulama navigasyonu: üst bar + yan menü (AppBar) ve alt sekmeler (TabBar).
 *
 * Menü native <dialog> ile açılır (customize-button ile aynı kalıp): odak tuzağı,
 * Escape, inert arka plan ve kapanışta odağın menü düğmesine dönmesi tarayıcıdan gelir.
 */
import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { lockBodyScroll } from '@/lib/modal'
import {
  NAV_ACCOUNT,
  NAV_GROUPS,
  NAV_PROFILE,
  NAV_TABS,
  isActiveRoute,
  routeLabel,
  type NavIconKind,
  type NavItem,
} from '@/lib/nav'
import BrandMark from './brand-mark'
import './app-nav.css'

const SHAPES: Record<NavIconKind | 'menu' | 'close', React.ReactNode> = {
  today: <><path d="M4 10.5 12 4l8 6.5V20H4z" /><path d="M9.5 20v-6h5v6" /></>,
  pill: <><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" /><path d="m8.5 8.5 7 7" /></>,
  journal: <><path d="M4 4v16h16" /><path d="m7 14 4-4 4 2 5-7" /></>,
  flask: <><path d="M9 3h6" /><path d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" /><path d="M7.5 14h9" /></>,
  chat: <><path d="M20 11a8 8 0 0 1-8 8H7l-4 3v-7a8 8 0 1 1 17-4Z" /><path d="M8 10h8M8 14h5" /></>,
  bell: <><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 8h-17C3.5 16 6 15 6 9" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>,
  overlap: <><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5v.01" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a8 8 0 0 1 16 0v1" /></>,
  sliders: <><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="3" /><circle cx="8" cy="17" r="3" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
}

function NavIcon({ kind }: { kind: keyof typeof SHAPES }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SHAPES[kind]}
    </svg>
  )
}

const current = (pathname: string, href: string) => (isActiveRoute(pathname, href) ? 'page' as const : undefined)

export function AppBar({ pathname }: { pathname: string }) {
  const drawerRef = useRef<HTMLDialogElement>(null)
  const releaseScroll = useRef<(() => void) | null>(null)
  const baseId = useId()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 48)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  // Tarayıcının geri/ileri tuşuyla rota değişirse menü açık kalmasın.
  useEffect(() => { drawerRef.current?.close() }, [pathname])
  // Menü açıkken oturum düşerse kabuk kaldırılır; sayfa kilitli kalmasın.
  useEffect(() => () => { releaseScroll.current?.(); releaseScroll.current = null }, [])

  const openDrawer = () => {
    const drawer = drawerRef.current
    if (!drawer || drawer.open) return
    drawer.showModal()
    releaseScroll.current = lockBodyScroll()
    setOpen(true)
  }
  const closeDrawer = () => drawerRef.current?.close()
  const onClosed = () => {
    releaseScroll.current?.()
    releaseScroll.current = null
    setOpen(false)
  }

  const renderItem = (item: NavItem) => (
    <li key={item.href}>
      <Link href={item.href} className="drawer-link" aria-current={current(pathname, item.href)} onClick={closeDrawer}>
        <NavIcon kind={item.icon} />
        <span>{item.label}</span>
      </Link>
    </li>
  )

  return (
    <header className="appbar" data-scrolled={scrolled || undefined}>
      <div className="appbar-inner">
        <button
          type="button"
          className="appbar-btn"
          aria-label="Menüyü aç"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={`${baseId}-drawer`}
          onClick={openDrawer}
        >
          <NavIcon kind="menu" />
        </button>
        {/* Sayfa başlığı kayınca marka yerini bölüm adına bırakır; asıl başlık sayfadaki h1'dir. */}
        <p className="appbar-title" aria-hidden="true">
          <span className="appbar-brand"><BrandMark size={20} /> LongevityAI</span>
          <span className="appbar-section">{routeLabel(pathname)}</span>
        </p>
        <Link href={NAV_PROFILE.href} className="appbar-btn" aria-label={NAV_PROFILE.label} aria-current={current(pathname, NAV_PROFILE.href)}>
          <NavIcon kind={NAV_PROFILE.icon} />
        </Link>
      </div>

      <dialog
        ref={drawerRef}
        id={`${baseId}-drawer`}
        className="drawer"
        aria-labelledby={`${baseId}-title`}
        onClose={onClosed}
        onClick={event => { if (event.target === event.currentTarget) closeDrawer() }}
      >
        <div className="drawer-panel">
          <div className="drawer-head">
            <h2 id={`${baseId}-title`} className="appbar-brand">Longevity<b>AI</b><span className="sr-only"> menüsü</span></h2>
            <button type="button" className="appbar-btn" aria-label="Menüyü kapat" onClick={closeDrawer}>
              <NavIcon kind="close" />
            </button>
          </div>
          <nav className="drawer-nav" aria-label="Tüm bölümler">
            <div className="drawer-scroll">
              {NAV_GROUPS.map((group, index) => (
                <section key={group.title} aria-labelledby={`${baseId}-group-${index}`}>
                  <h3 id={`${baseId}-group-${index}`} className="drawer-group">{group.title}</h3>
                  <ul>{group.items.map(renderItem)}</ul>
                </section>
              ))}
            </div>
            <ul className="drawer-account" aria-label="Hesap">{NAV_ACCOUNT.map(renderItem)}</ul>
          </nav>
        </div>
      </dialog>
    </header>
  )
}

export function TabBar({ pathname }: { pathname: string }) {
  return (
    <nav className="app-nav tabbar" aria-label="Ana menü">
      {NAV_TABS.map(tab => (
        <Link key={tab.href} href={tab.href} className="app-nav-link" aria-current={current(pathname, tab.href)}>
          <NavIcon kind={tab.icon} />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  )
}
