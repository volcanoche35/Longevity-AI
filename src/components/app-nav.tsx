'use client'

/**
 * Uygulama navigasyonu.
 *  - <1024px: yapışkan üst bar (marka/bölüm adı + baş harf avatarı) ve yüzen hap
 *    biçimli 4 sekmeli alt bar (TabBar).
 *  - ≥1024px: solda 248px sabit yan menü (SideNav, tüm rotalar gruplu); üst bar ve
 *    alt bar CSS ile gizlenir (app-nav.css).
 *
 * Avatar menüsü WAI-ARIA "menu button" kalıbı: aria-haspopup="menu" + aria-expanded,
 * açılınca odak ilk öğeye gider; ok tuşları/Home/End gezinir; Esc, Tab, dışarı
 * tıklama ve rota değişimi menüyü kapatır. Sekme olmayan her rota buradadır.
 */
import Link from 'next/link'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { loadProfile, onProfileChange } from '@/lib/profile'
import {
  BRAND_NAME,
  NAV_ACCOUNT,
  NAV_GROUPS,
  NAV_MENU,
  NAV_TABS,
  isActiveRoute,
  routeLabel,
  type NavIconKind,
  type NavItem,
} from '@/lib/nav'
import BrandMark from './brand-mark'
import BrandOrb from './three/brand-orb'
import './app-nav.css'

const SHAPES: Record<NavIconKind, React.ReactNode> = {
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
}

function NavIcon({ kind }: { kind: NavIconKind }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SHAPES[kind]}
    </svg>
  )
}

const current = (pathname: string, href: string) => (isActiveRoute(pathname, href) ? 'page' as const : undefined)

function Brand({ size = 20 }: { size?: number }) {
  return (
    <span className="nav-brand">
      <span className="nav-brand-tile" aria-hidden="true"><BrandMark size={size} /></span>
      <span className="nav-brand-name">{BRAND_NAME}</span>
    </span>
  )
}

/** Profil adının baş harfi (yoksa boş → kişi ikonu). Sunucuda boş. */
const profileInitial = () => (loadProfile().displayName ?? '').trim().charAt(0).toLocaleUpperCase('tr-TR')

/** Sağ üstteki avatar düğmesi + hesap menüsü (yalnız <1024px görünür). */
function AvatarMenu({ pathname }: { pathname: string }) {
  const baseId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  // Menü hangi rotada açıldıysa yalnız orada açık sayılır: rota değişince kendiliğinden kapanır.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
  const close = (restoreFocus: boolean) => {
    setOpenOn(null)
    if (restoreFocus) buttonRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return
      setOpenOn(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpenOn(null)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const onMenuKeyDown = (event: React.KeyboardEvent) => {
    const list = items()
    const index = list.indexOf(document.activeElement as HTMLElement)
    const move = (next: number) => { event.preventDefault(); list[(next + list.length) % list.length]?.focus() }
    if (event.key === 'ArrowDown') move(index + 1)
    else if (event.key === 'ArrowUp') move(index - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(list.length - 1)
    else if (event.key === 'Tab') close(false)
  }

  const accountCount = NAV_ACCOUNT.length
  const initial = useSyncExternalStore(onProfileChange, profileInitial, () => '')
  return (
    <div className="avatar-wrap">
      <button
        ref={buttonRef}
        type="button"
        id={`${baseId}-button`}
        className="avatar-btn"
        aria-label="Hesap menüsü"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${baseId}-menu`}
        onClick={() => setOpenOn(open ? null : pathname)}
      >
        <span className="avatar-circle" aria-hidden="true">{initial || <NavIcon kind="profile" />}</span>
      </button>
      <div
        ref={menuRef}
        id={`${baseId}-menu`}
        className="avatar-menu"
        role="menu"
        aria-labelledby={`${baseId}-button`}
        hidden={!open}
        onKeyDown={onMenuKeyDown}
      >
        {NAV_MENU.map((item, index) => (
          <div key={item.href} role="none">
            {index === accountCount && <div className="avatar-sep" role="separator" />}
            <Link
              href={item.href}
              role="menuitem"
              tabIndex={-1}
              className="avatar-item"
              aria-current={current(pathname, item.href)}
              onClick={() => close(false)}
            >
              <NavIcon kind={item.icon} />
              <span>{item.label}</span>
            </Link>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Mobil üst bar: marka (kayınca bölüm adı) + avatar menüsü. */
export function AppBar({ pathname }: { pathname: string }) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 48)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <header className="appbar" data-scrolled={scrolled || undefined}>
      <div className="appbar-inner">
        {/* Sayfa başlığı kayınca marka yerini bölüm adına bırakır; asıl başlık sayfadaki h1'dir. */}
        <p className="appbar-title" aria-hidden="true">
          <span className="appbar-brand"><Brand size={18} /></span>
          <span className="appbar-section">{routeLabel(pathname)}</span>
        </p>
        <AvatarMenu pathname={pathname} />
      </div>
    </header>
  )
}

/** Masaüstü (≥1024px) yan menü: üstte marka, gruplu tüm rotalar, altta hesap. */
export function SideNav({ pathname }: { pathname: string }) {
  const baseId = useId()
  const renderItem = (item: NavItem) => (
    <li key={item.href}>
      <Link href={item.href} className="side-link" aria-current={current(pathname, item.href)}>
        <NavIcon kind={item.icon} />
        <span>{item.label}</span>
      </Link>
    </li>
  )
  return (
    <aside className="sidenav">
      <Link href="/dashboard" className="sidenav-brand" aria-label={`${BRAND_NAME} · Bugün`}>
        <span className="nav-brand nav-brand--side">
          {/* Masaüstünde canlı orb (three, dinamik yüklenir); yüklenemezse statik SVG kalır. */}
          <span className="nav-brand-tile nav-brand-tile--orb" aria-hidden="true"><BrandMark size={22} /><BrandOrb /></span>
          <span className="nav-brand-text">
            <span className="nav-brand-name">{BRAND_NAME}</span>
            <span className="nav-brand-sub">Kişisel takviye defteri</span>
          </span>
        </span>
      </Link>
      <nav className="sidenav-nav" aria-label="Ana menü">
        <div className="sidenav-scroll">
          {NAV_GROUPS.map((group, index) => (
            <section key={group.title} aria-labelledby={`${baseId}-group-${index}`}>
              <h2 id={`${baseId}-group-${index}`} className="side-group">{group.title}</h2>
              <ul>{group.items.map(renderItem)}</ul>
            </section>
          ))}
        </div>
        <ul className="sidenav-account" aria-label="Hesap">{NAV_ACCOUNT.map(renderItem)}</ul>
      </nav>
    </aside>
  )
}

/** Mobil alt bar: 4 sekme (≥1024px gizli). */
export function TabBar({ pathname }: { pathname: string }) {
  return (
    <nav className="app-nav tabbar" aria-label="Ana menü">
      {NAV_TABS.map(tab => (
        <Link key={tab.href} href={tab.href} className="app-nav-link" aria-current={current(pathname, tab.href)}>
          <span className="app-nav-icon"><NavIcon kind={tab.icon} /></span>
          <span className="app-nav-label">{tab.label}</span>
        </Link>
      ))}
    </nav>
  )
}
