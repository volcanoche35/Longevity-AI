'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import BrandMark from '@/components/brand-mark'
import { supabase } from '@/lib/data'
import '../auth.css'

export default function ResetPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    if (!supabase) return
    // E-posta bağlantısıyla gelindiyse recovery moduna geç.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setStatus(''); setLoading(true)
    if (!supabase) { setError('Oturum servisi kullanılamıyor.'); setLoading(false); return }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/reset` })
    setLoading(false)
    if (error) setError(error.message)
    else setStatus('Sıfırlama bağlantısı e-postana gönderildi. Gelen kutusunu kontrol et.')
  }

  const setNewPassword = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setStatus(''); setLoading(true)
    if (!supabase) { setError('Oturum servisi kullanılamıyor.'); setLoading(false); return }
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) setError(error.message)
    else { setStatus('Şifren güncellendi. Giriş yapabilirsin.'); setTimeout(() => router.replace('/auth'), 1500) }
  }

  return (
    <main className="auth-main">
      <div className="auth-card">
        <div className="auth-head">
          <span className="auth-brand" aria-hidden="true"><BrandMark size={26} /></span>
          <h1 className="auth-title">Parola Sıfırlama</h1>
          <p className="auth-sub">{recovery ? 'Yeni şifreni belirle' : 'E-postana sıfırlama bağlantısı gönder'}</p>
        </div>

        {!recovery ? (
          <form onSubmit={requestReset} className="auth-form">
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="E-posta" required className="auth-input" />
            <button type="submit" disabled={loading} className="auth-primary">
              {loading ? 'Gönderiliyor…' : 'Sıfırlama bağlantısı gönder'}
            </button>
          </form>
        ) : (
          <form onSubmit={setNewPassword} className="auth-form">
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Yeni şifre" required minLength={6} className="auth-input" />
            <button type="submit" disabled={loading} className="auth-primary">
              {loading ? 'Güncelleniyor…' : 'Şifreyi güncelle'}
            </button>
          </form>
        )}

        {error && <p className="auth-error" role="alert">{error}</p>}
        {status && <p className="auth-status" role="status">{status}</p>}

        <button type="button" onClick={() => router.replace('/auth')} className="auth-link">
          Girişe dön
        </button>
      </div>
    </main>
  )
}
