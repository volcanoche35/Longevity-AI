'use client'

import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { THEMES, DEFAULT_THEME, normalizeThemeId, type ThemeId } from '@/lib/themes'
import './theme-selector.css'

const KEY = 'biotrack.theme.v1'

/** Kayıtlı temayı okur; eski 10 temalık id'leri light/dark'a göçürüp geri yazar. */
export function getStoredTheme(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME
  try {
    const raw = localStorage.getItem(KEY)
    const id = normalizeThemeId(raw)
    if (raw !== null && raw !== id) localStorage.setItem(KEY, id)
    return id
  } catch { return DEFAULT_THEME }
}

export function applyTheme(value: string) {
  const id = normalizeThemeId(value)
  document.documentElement.setAttribute('data-theme', id)
  try { localStorage.setItem(KEY, id) } catch { /* yer yoksa sessiz geç */ }
}

/** Ayarlar sayfasında kullanılan tema seçici — renk önizlemeli iki kart. */
export default function ThemeSelector() {
  const [current, setCurrent] = useState<ThemeId>(DEFAULT_THEME)

  useEffect(() => { setCurrent(getStoredTheme()) }, [])

  return (
    <div className="theme-grid" role="radiogroup" aria-label="Tema seçimi">
      {THEMES.map(t => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={t.id === current}
          className={`theme-card${t.id === current ? ' is-on' : ''}`}
          onClick={() => { applyTheme(t.id); setCurrent(t.id) }}
        >
          {/* data-theme alt ağaçta o temanın token'larını açar; önizleme gerçek token'ları gösterir */}
          <span className="theme-preview" data-theme={t.id} aria-hidden="true">
            <span className="theme-preview-card"><span className="theme-preview-dot" /><span className="theme-preview-line" /></span>
            <span className="theme-preview-card"><span className="theme-preview-dot" /><span className="theme-preview-line theme-preview-line--short" /></span>
          </span>
          <span className="theme-foot">
            <span className="theme-name">{t.name}</span>
            <span className="theme-check" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span>
          </span>
        </button>
      ))}
    </div>
  )
}
