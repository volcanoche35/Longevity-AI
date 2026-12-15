'use client'

import { useEffect, useState } from 'react'
import { supabase, IS_DEMO } from '@/lib/data'
import AuthPage from './auth/page'
import ReminderBanner from '@/components/reminder-banner'
import { AppBar, SideNav, TabBar } from '@/components/app-nav'
import { usePathname, useRouter } from 'next/navigation'

type SessionState = { user: { email?: string | null; id: string } } | null

export default function AppShell({ children }: { children: React.ReactNode }) {
  /**
   * Yerel mod = demo bayrağı VEYA gerçek Supabase yapılandırması yok.
   * Bu durumda auth kapalıdır; sahte oturum/e-posta üretilmez ve bekleme ekranı
   * sonsuza kadar dönmez.
   */
  const localMode = IS_DEMO || !supabase
  const remoteAuth = !localMode

  const [session, setSession] = useState<SessionState>(null)
  const [loading, setLoading] = useState(remoteAuth)
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (!remoteAuth || !supabase) return
    let active = true
    supabase.auth.getSession()
      .then(({ data }) => { if (active) setSession(data.session) })
      .catch(() => { if (active) setSession(null) })
      .finally(() => { if (active) setLoading(false) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => { active = false; subscription.unsubscribe() }
  }, [remoteAuth])

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(registration => registration.update()).catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (!loading && session && (pathname === '/onboarding' || pathname === '/' || pathname === '/auth')) {
      router.replace('/dashboard')
    }
  }, [loading, session, pathname, router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
        <p className="text-sm text-[var(--text-2)]" role="status">Yükleniyor…</p>
      </div>
    )
  }
  // Giriş yapmış kullanıcı onboarding/kök/auth'e takılırsa ana ekrana yönlendir (useEffect ile).
  if (session && (pathname === '/onboarding' || pathname === '/' || pathname === '/auth')) return null
  // Girişsiz: onboarding, auth ve kök dışındaki rotalar login'e döner.
  if (!session && remoteAuth && pathname !== '/auth' && pathname !== '/onboarding' && pathname !== '/') return <AuthPage />

  // Bugün ekranı masaüstünde iki sütuna (en çok 960px) açılır; diğer sayfalar mobil kolonda kalır.
  const wide = pathname.startsWith('/dashboard')
  const mainWidth = wide
    ? 'max-w-7xl w-full md:px-6 md:pt-2'
    : 'max-w-lg w-full'
  // Giriş öncesi ekranlar (onboarding, auth, kök): uygulama navigasyonu ve hatırlatma çubuğu gizlenir.
  const hideChrome = pathname === '/onboarding' || pathname === '/auth' || pathname === '/'

  return (
    <div className={`min-h-screen ${hideChrome ? '' : 'app-frame--nav'}`}>
      {!hideChrome && <SideNav pathname={pathname} />}
      {!hideChrome && <AppBar pathname={pathname} />}
      <main className={`mx-auto ${hideChrome ? 'min-h-screen' : 'app-view'} ${mainWidth}`} data-route={pathname}>
        {!remoteAuth && !IS_DEMO && (
          <div className="px-4 pt-3">
            <p
              className="text-xs leading-snug rounded-xl px-3 py-2 border bg-[var(--surface)] border-[var(--line)] text-[var(--amber)]"
            >
              Yerel mod: Supabase yapılandırılmamış. Üyelik kapalı, veriler yalnızca bu cihazda tutulur.
            </p>
          </div>
        )}
        {!hideChrome && <ReminderBanner />}
        {children}
      </main>
      {!hideChrome && <TabBar pathname={pathname} />}
    </div>
  )
}
