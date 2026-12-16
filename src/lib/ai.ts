/**
 * Sunucu tarafı AI istemcisi — OpenRouter geçidi.
 * Bu modül ASLA client component içinden import edilmez; anahtar yalnızca
 * Route Handler (src/app/api/ai/route.ts) üzerinden kullanılır.
 */

export type ChatRole = 'user' | 'assistant' | 'system'
export interface ChatMessage { role: ChatRole; content: string }

export interface AIReply {
  content: string
  model: string
  providerNote?: string
}

class AIError extends Error {
  status: number
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}

const TIMEOUT_MS = 45_000

function requireConfig() {
  const key = process.env.OPENROUTER_API_KEY
  if (!key || key.length < 20) throw new AIError('AI yapılandırması eksik (anahtar tanımsız)', 500)
  // DÜZELTME: eski yapılandırmada "api.openrouter.ai" vardı — böyle bir domain yok.
  const base = (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1')
    .replace('api.openrouter.ai', 'openrouter.ai')
    .replace(/\/+$/, '')
  const site = process.env.SITE_URL || 'http://localhost:3000'
  return {
    key,
    base,
    models: [process.env.AI_MODEL, process.env.AI_MODEL_FALLBACK]
      .filter((m): m is string => Boolean(m && m.trim()))
      .map(m => m.trim()),
    headers: {
      'HTTP-Referer': site,
      'X-Title': 'LongevityAI',
    },
  }
}

async function callModel(
  cfg: ReturnType<typeof requireConfig>,
  model: string,
  messages: ChatMessage[],
): Promise<string | null> {
  let res: Response
  try {
    res = await fetch(`${cfg.base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.key}`,
        ...cfg.headers,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.3,
        // Sağlık verisi: eğitimde kullanılmasın + sıfır veri saklama (ZDR).
        provider: { data_collection: 'deny', zdr: true },
        // Reasoning modelleri bütçeyi akıl yürütmeye harcayabiliyor: reasoning
        // açıkken içerik BOŞ dönebiliyordu (finish_reason=length, 45 sn timeout).
        // Bu uygulamada düşünme zincirine ihtiyaç yok — kapat, hızlı ve kararlı cevap al.
        reasoning: { enabled: false },
        max_tokens: 6000,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    // Ağ hatası / 45 sn zaman aşımı: yedek modele geçebilmek için null dön (fırlatma).
    console.error(`[ai] ${model} → istek hatası: ${error instanceof Error ? error.message : String(error)}`)
    return null
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    console.error(`[ai] ${model} → HTTP ${res.status}: ${detail.slice(0, 200)}`)
    return null
  }

  const data = (await res.json()) as {
    choices?: { finish_reason?: string; message?: { content?: string; reasoning?: string } }[]
  }
  const choice = data.choices?.[0]
  const content = choice?.message?.content
  if (typeof content === 'string' && content.trim()) return content.trim()
  // Boş içerik: reasoning tüm bütçeyi yemiş (finish_reason=length) ya da model sessiz kalmış
  // olabilir — görünür kıl, üst katman yedek modele geçebilsin.
  console.error(`[ai] ${model} → boş içerik (finish=${choice?.finish_reason ?? '?'}, reasoning=${choice?.message?.reasoning ? 'var' : 'yok'})`)
  return null
}

/**
 * Yedek model zinciri: env'deki modeller önce; sonra kod içi son çare.
 * Env'deki yedek model ZDR politikasıyla uyumsuz çıkarsa (404) ya da boş dönerse
 * istek sahipsiz kalmasın diye ZDR uyumlu doğrulanmış model eklenir.
 */
const LAST_RESORT_MODELS = ['google/gemini-3-flash-preview']

export function modelChain(envModels: (string | undefined | null)[]): string[] {
  const out: string[] = []
  for (const raw of envModels) {
    const m = typeof raw === 'string' ? raw.trim() : ''
    if (m && !out.includes(m)) out.push(m)
  }
  for (const m of LAST_RESORT_MODELS) {
    if (!out.includes(m)) out.push(m)
  }
  return out
}

export async function askAI(messages: ChatMessage[]): Promise<AIReply> {
  const cfg = requireConfig()
  const models = modelChain(cfg.models)

  for (const model of models) {
    // Boş içerik geçici olabilir (sağlayıcı dalgalanması): aynı modeli bir kez daha dene.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const content = await callModel(cfg, model, messages)
      if (content) {
        return {
          content,
          model,
          providerNote: model === models[0] ? undefined : 'yedek model ile cevaplandı',
        }
      }
    }
  }
  throw new AIError('AI sağlayıcısına ulaşılamadı, birazdan tekrar dene', 502)
}

export function isAIConfigured(): boolean {
  const key = process.env.OPENROUTER_API_KEY
  return Boolean(key && key.length > 20)
}
