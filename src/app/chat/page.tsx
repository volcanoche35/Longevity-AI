'use client'

import { Suspense, useState, useEffect, useRef, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Icon, { type IconName } from '@/components/icon'
import '@/components/chat.css'
import { SYSTEMS } from '@/lib/anatomy-regions'
import { loadProfile, onProfileChange } from '@/lib/profile'
import { useSearchParams } from 'next/navigation'
import { listSupplements, askAssistant } from '@/lib/data'

interface Message { role: 'user' | 'assistant'; content: string; model?: string }

/** Model cevapları markdown karışımı döndürüyor; saf React text içinde ** görünmesin.
 *  Bağımlısız, minimal satır-içi biçimlendirme (kalın + madde işareti). */
function renderRich(text: string): React.ReactNode {
  const lines = text.split('\n')
  return lines.map((line, li) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((seg, si) =>
      seg.startsWith('**') && seg.endsWith('**') && seg.length > 4
        ? <strong key={si}>{seg.slice(2, -2)}</strong>
        : <span key={si}>{seg.replace(/^#+\s*/, '')}</span>,
    )
    const isBullet = /^\s*[-•*]\s+/.test(line)
    return (
      <div key={li} className={isBullet ? 'chat-bullet' : undefined}>
        {isBullet && <span>• </span>}
        {parts}
      </div>
    )
  })
}

const QUICK_QUESTIONS: { text: string; icon: IconName; tone: string }[] = [
  { text: 'Bu iki takviye birlikte alınır mı?', icon: 'handshake', tone: 'primary' },
  { text: 'Hangi saatte almalıyım?', icon: 'clock', tone: 'morning' },
  { text: 'Yan etkileri neler?', icon: 'alert', tone: 'warn' },
  { text: 'Ürün etiketini nasıl okumalıyım?', icon: 'file-text', tone: 'night' },
]

export default function ChatPage() {
  return <Suspense fallback={<div className="p-4">AI ekranı yükleniyor…</div>}><ChatContent /></Suspense>
}
function ChatContent() {
  const requestedSystem = useSearchParams().get('system')
  const system = SYSTEMS.find(item => item.name === requestedSystem)?.name
  const profileEnabled = useSyncExternalStore(onProfileChange, () => loadProfile().aiProfileConsent, () => false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [supplements, setSupplements] = useState<string[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listSupplements()
      .then(rows => setSupplements(rows.map(s => s.name)))
      .catch(() => setSupplements([]))
  }, [])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const send = async (text?: string) => {
    if (loading) return
    const msgText = text || input
    if (!msgText.trim()) return
    const userMsg: Message = { role: 'user', content: system && messages.length === 0 ? `Seçtiğim sistem: ${system}. ${msgText}` : msgText }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      const reply = await askAssistant([...messages, userMsg], supplements)
      setMessages(prev => [...prev, { role: 'assistant', content: reply.content, model: reply.model }])
    } catch (err) {
      const text = err instanceof Error ? err.message : 'bilinmeyen hata'
      setMessages(prev => [...prev, { role: 'assistant', content: `AI yanıtı alınamadı: ${text}` }])
    }
    setLoading(false)
  }

  const lastModel = [...messages].reverse().find(m => m.role === 'assistant' && m.model)?.model

  return (
    <div className="chat-shell">
      <header className="chat-head">
        <div className="chat-head-row">
          <div className="chat-title-wrap">
            <span className="icon-badge" data-tone="primary" aria-hidden="true"><Icon name="sparkles" size={20} /></span>
            <h2 className="chat-title">Kişisel asistan</h2>
          </div>
          <div className="chat-head-actions">
            <details className="chat-info">
              <summary aria-label="Asistan hakkında bilgi"><Icon name="info" size={20} /></summary>
              <div className="chat-info-body">
                <p>Bu asistan tıbbi tavsiye veya teşhis vermez. Yanıtlar genel bilgidir; ilaç kullanıyorsan ya da bir sağlık durumun varsa kararlarını doktorunla birlikte al.</p>
                <p>Gönderdiğin mesaj ve takviye adların yanıt için AI sağlayıcısına iletilir.</p>
                <p>Yanıtı üreten model: <b>{lastModel ? lastModel.split('/').pop() : 'henüz yanıt yok'}</b></p>
              </div>
            </details>
          </div>
        </div>
        <Link href="/profile" className="chat-meta">{profileEnabled ? 'Profil bilgilerin yanıtı kişiselleştirmek için paylaşılacak · Yönet →' : 'Profil paylaşımı kapalı · Açmak için profil →'}</Link>
        {system && <p className="chat-meta chat-meta--warn">Seçili sistem: {system} · yalnız sen gönderince AI’a iletilir</p>}
        {supplements.length > 0 && (
          <div className="chat-chips">
            {supplements.map(s => <span key={s} className="chat-chip">{s}</span>)}
          </div>
        )}
      </header>

      <div className="chat-log">
        {messages.length === 0 && (
          <div className="chat-empty">
            <p className="chat-empty-title">Takviyelerin hakkında soru sor</p>
            <ul className="chat-quick">
              {QUICK_QUESTIONS.map(q => (
                <li key={q.text}>
                  <button type="button" onClick={() => send(q.text)}>
                    <span className="icon-badge icon-badge--sm" data-tone={q.tone} aria-hidden="true"><Icon name={q.icon} size={16} /></span>
                    <span className="chat-quick-text">{q.text}</span>
                    <span className="chat-quick-arrow" aria-hidden="true">→</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) => (
          m.role === 'user'
            ? <div key={i} className="chat-row-user animate-fade-in"><div className="chat-bubble-user">{renderRich(m.content)}</div></div>
            : <div key={i} className="chat-msg-assistant animate-fade-in">{renderRich(m.content)}</div>
        ))}
        {loading && <p className="chat-status" role="status">Yanıt hazırlanıyor…</p>}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-bar">
        <div className="chat-input-row">
          <input value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send()}
            aria-label="Mesajın"
            placeholder="Takviyelerin hakkında sor…"
            className="chat-input" />
          <button type="button" onClick={() => send()} disabled={loading} className="chat-send">
            <Icon name="send" size={20} label="Gönder" />
          </button>
        </div>
        <p className="chat-disclaimer">Tıbbi tavsiye değildir; sağlık kararlarını doktorunla birlikte al.</p>
      </div>
    </div>
  )
}
