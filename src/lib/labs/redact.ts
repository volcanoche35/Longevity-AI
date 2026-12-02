/**
 * Kimlik satırı silme + maskeleme (KVKK, spec Bölüm 2).
 *
 * Ayrıştırmadan ÖNCE çağrılır: ad/TC/protokol/doğum tarihi/adres/telefon/doktor/kurum gibi
 * kimlik etiketli satırları TAMAMEN atar; kalan metinde 11 haneli TC, telefon ve e-postayı maskeler.
 * Böylece çıktıda ad/TC/protokol hiç geçmez. Ham metin hiçbir yere yazılmaz.
 */

const LABELS = [
  'ad soyad', 'adı soyadı', 'ad-soyad', 'adsoyad',
  'hasta adı', 'hasta ad', 'hasta no', 'hasta numarası',
  't.c. kimlik no', 't.c. kimlik', 'tc kimlik no', 'tc kimlik', 'tckn', 'tckimlik', 'kimlik no',
  'protokol no', 'protokol',
  'barkod no', 'barkod', 'dosya no', 'kayıt no',
  'doğum tarihi', 'doğum yeri', 'doğum',
  'adres', 'telefon', 'tel no', 'gsm', 'cep telefonu',
  'e-posta', 'e mail', 'eposta', 'email',
  'doktor', 'dr', 'kurum', 'hastane', 'laboratuvar', 'lab adı', 'klinik',
]

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ID_RE = new RegExp('^\\s*(' + LABELS.map(escapeRe).join('|') + ')\\b')

function mask(text: string): string {
  return text
    .replace(/\b\d{11}\b/g, '[maskeli]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[maskeli]')
    .replace(/\b0?\d{3}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g, '[maskeli]')
}

export interface RedactResult {
  text: string
  removedLines: number
}

export function redactIdentifiers(text: string): RedactResult {
  if (!text) return { text: '', removedLines: 0 }
  const lines = text.split(/\r?\n/)
  const kept: string[] = []
  let removedLines = 0
  for (const line of lines) {
    const low = line.trim().toLocaleLowerCase('tr')
    if (low && ID_RE.test(low)) {
      removedLines++
      continue
    }
    kept.push(mask(line))
  }
  return { text: kept.join('\n'), removedLines }
}
