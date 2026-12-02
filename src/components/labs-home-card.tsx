'use client'

/**
 * Ana sayfa "Tahlillerim" kartı — salt okunur. Son raporun kayıtlı değerlerini ve
 * işaretlerini gösterir; yorum üretmez. Ekleme, trend ve notlar /labs'tadır.
 */
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getAnalyte } from '@/lib/labs/catalog'
import { INTERPRETATION_LABEL } from '@/lib/labs/interpret'
import { LABS_KEY, loadLabReportsAsync, type LabReport, type LabResult } from '@/lib/labs/store'
import { summarizeLatestReport } from '@/lib/labs/summary'
import { onStorageKey } from '@/lib/local-store'
import './labs-home-card.css'

function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** /labs ile aynı biçim: binlik ayracı yok, "<" / ">" korunur. */
function formatValue({ value, comparator }: LabResult): string {
  if (value === null) return '—'
  return `${comparator ?? ''}${value.toLocaleString('tr-TR', { useGrouping: false, maximumFractionDigits: 6 })}`
}

export default function LabsHomeCard() {
  const [reports, setReports] = useState<LabReport[] | null>(null)
  const [failed, setFailed] = useState(false)
  const loadSeq = useRef(0)

  const reload = useCallback(() => {
    const seq = ++loadSeq.current
    loadLabReportsAsync()
      .then(next => {
        if (seq !== loadSeq.current) return
        setReports(next)
        setFailed(false)
      })
      .catch(() => { if (seq === loadSeq.current) setFailed(true) })
  }, [])

  useEffect(() => {
    reload()
    return onStorageKey(LABS_KEY, reload)
  }, [reload])

  const summary = reports ? summarizeLatestReport(reports) : null

  return (
    <section className="dv-card lh-card" aria-labelledby="lh-title" aria-busy={reports === null && !failed}>
      <div>
        <h2 id="lh-title" className="dv-card-title">Tahlillerim</h2>
        {summary && (
          <p className="lh-meta">
            Son tahlil {formatDay(summary.takenOn)} · {summary.total} sonuç
            {summary.critical > 0 && <> · <b>{summary.critical} kritik işaret</b></>}
            {summary.outside > 0 && <> · {summary.outside} aralık dışı</>}
          </p>
        )}
      </div>

      {failed ? (
        <>
          <p className="lh-text" role="alert">Tahliller yüklenemedi.</p>
          <div className="lh-actions">
            <button type="button" className="lh-cta" onClick={reload}>Yeniden dene</button>
            <Link href="/labs" className="lh-cta lh-cta--quiet">Tahlillerim’e git</Link>
          </div>
        </>
      ) : reports === null ? (
        <p className="lh-text">Tahliller yükleniyor…</p>
      ) : summary ? (
        <>
          <ul className="lh-list">
            {summary.shown.map((result, index) => (
              <li key={`${result.analyteCode}-${index}`} className="lh-row">
                <span className="lh-name">{getAnalyte(result.analyteCode)?.nameTr ?? result.analyteCode}</span>
                <span className="lh-value">{formatValue(result)} <small>{result.unit}</small></span>
                <span className="lh-flag" data-flag={result.interpretation}>{INTERPRETATION_LABEL[result.interpretation]}</span>
              </li>
            ))}
          </ul>
          <Link href="/labs" className="lh-cta">
            Tahlillerim’e git <span aria-hidden="true">→</span>
          </Link>
        </>
      ) : (
        <>
          <p className="lh-text">
            Kan tahlili sonuçlarını bir arada tut, zaman içindeki değişimi gör. Değerleri elle girebilir ya da
            laboratuvarın verdiği PDF’ten aktarabilirsin.
          </p>
          <Link href="/labs" className="lh-cta lh-cta--primary">Tahlil ekle</Link>
        </>
      )}
    </section>
  )
}
