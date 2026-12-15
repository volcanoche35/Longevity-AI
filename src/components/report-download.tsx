'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileDown } from 'lucide-react'
import { supabase, isRemoteMode } from '@/lib/supabase'

/**
 * "Sağlık özetini indir (PDF)" — kullanıcı kendi verisinden sunucuda üretilen
 * PDF raporu indirir. Canlı modda Bearer token ile /api/report/pdf çağrılır;
 * demo modda (giriş yok) rapor üretilemeyeceği açıkça söylenir.
 */
export default function ReportDownload() {
  const [days, setDays] = useState<7 | 30>(7)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const remote = isRemoteMode()

  async function download() {
    if (!supabase) {
      setError('Rapor hizmeti kullanılamıyor.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setError('Rapor için giriş yapmalısın.')
        return
      }
      const res = await fetch(`/api/report/pdf?days=${days}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null
        setError(data?.error || 'Rapor indirilemedi.')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const disposition = res.headers.get('content-disposition') || ''
      const match = /filename="?([^";]+)"?/.exec(disposition)
      a.download = match?.[1] || 'saglik-ozeti.pdf'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rapor indirilemedi.')
    } finally {
      setBusy(false)
    }
  }

  const head = (
    <div className="dv-card-head">
      <span className="icon-badge" data-tone="night" aria-hidden="true"><FileDown size={20} strokeWidth={1.75} /></span>
      <div className="dv-card-heading">
        <h2 className="dv-card-title">Sağlık özetini indir (PDF)</h2>
        <p className="dv-card-sub">{remote ? 'Profilin, takviyelerin ve uyum geçmişin tek PDF’te.' : 'Rapor için giriş yapman gerekiyor.'}</p>
      </div>
    </div>
  )

  if (!remote) {
    return (
      <div className="dv-card">
        {head}
        <Link href="/auth" className="btn btn-secondary rd-login">Giriş yap <span aria-hidden="true">→</span></Link>
      </div>
    )
  }

  return (
    <div className="dv-card">
      {head}
      <div className="rd-actions">
        <div role="group" aria-label="Rapor kapsamı" className="rd-scope">
          {([7, 30] as const).map(d => (
            <button
              key={d}
              type="button"
              className="rd-seg"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
            >
              Son {d} gün
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={download}
          disabled={busy}
          className="btn btn-secondary"
        >
          {busy ? 'Hazırlanıyor…' : 'Sağlık özetimi indir (PDF)'}
        </button>
      </div>
      {error && <p className="dv-alert rd-note" role="alert">{error}</p>}
      <p className="rd-note">
        Rapor, verilerinden anlık üretilir; teşhis değildir.
      </p>
    </div>
  )
}
