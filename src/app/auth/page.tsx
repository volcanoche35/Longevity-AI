'use client'

import { useState } from 'react'
import Link from 'next/link'
import BrandMark from '@/components/brand-mark'
import { supabase, IS_DEMO } from '@/lib/data'
import { ensureProfile } from '@/lib/profile'
import { KVKK_SECTIONS, KVKK_CONSENT_LABEL, KVKK_CONSENT_VERSION } from '@/lib/kvkk'
import './auth.css'

export default function AuthPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLogin, setIsLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [consent, setConsent] = useState(false)

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (IS_DEMO || !supabase) {
      setError('Şu an demo modunda: hesap açma kapalı. Uygulama demo verisiyle çalışıyor.')
      setLoading(false)
      return
    }

    if (isLogin) {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) setError(authError.message)
      else void ensureProfile(email.split('@')[0])
    } else {
      if (!consent) { setError("Kayıt olmak için Aydınlatma Metni'ni okuyup açık rıza vermelisin."); setLoading(false); return }
      const { data, error: authError } = await supabase.auth.signUp({ email, password })
      if (authError) setError(authError.message)
      else if (data.user) {
        // Profil satırı (idempotent upsert); hata sessiz yutulur.
        try {
          const { error: profileError } = await supabase.from('profiles').upsert(
            { id: data.user.id, display_name: email.split('@')[0], onboarding_complete: false, consent_version: KVKK_CONSENT_VERSION, consent_at: new Date().toISOString() },
            { onConflict: 'id', ignoreDuplicates: true },
          )
          if (profileError) console.warn('[auth] profil oluşturulamadı:', profileError.message)
        } catch (err) { console.warn('[auth] profil oluşturulamadı:', err) }
      }
    }
    setLoading(false)
  }

  return (
    <main className="auth-main">
      <div className="auth-card">
        <div className="auth-head">
          <span className="auth-brand" aria-hidden="true"><BrandMark size={26} /></span>
          <h1 className="auth-title">LongevityAI</h1>
          <p className="auth-sub">Longevity AI Asistanın</p>
        </div>

        <form onSubmit={handleAuth} className="auth-form">
          <input
            type="email" value={email} onChange={e => setEmail(e.target.value)}
            placeholder="E-posta" required
            className="auth-input"
          />
          <input
            type="password" value={password} onChange={e => setPassword(e.target.value)}
            placeholder="Şifre" required minLength={6}
            className="auth-input"
          />

          {error && <p className="auth-error" role="alert">{error}</p>}

          {!isLogin && (
            <>
              <details className="auth-kvkk">
                <summary>Aydınlatma Metni (KVKK)</summary>
                <div className="auth-kvkk-body">
                  {KVKK_SECTIONS.map(s => (
                    <div key={s.title}>
                      <p className="auth-kvkk-title">{s.title}</p>
                      <p className="whitespace-pre-line">{s.body}</p>
                    </div>
                  ))}
                </div>
              </details>
              <label className="auth-consent">
                <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
                <span>{KVKK_CONSENT_LABEL}</span>
              </label>
            </>
          )}

          <button type="submit" disabled={loading} className="auth-primary">
            {loading ? 'Bekle...' : isLogin ? 'Giriş Yap' : 'Kayıt Ol'}
          </button>
        </form>

        <button type="button" onClick={() => { setIsLogin(!isLogin); setError('') }} className="auth-link">
          {isLogin ? 'Hesabın yok mu? Kayıt ol' : 'Hesabın var mı? Giriş yap'}
        </button>
        {isLogin && <Link href="/auth/reset" className="auth-link">Şifremi unuttum</Link>}
      </div>
    </main>
  )
}
