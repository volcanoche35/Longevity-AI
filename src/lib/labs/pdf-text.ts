/**
 * Tarayıcıda PDF metin çıkarma (spec D5=5a). Dosya cihazdan çıkmaz; `unpdf`
 * (serverless PDF.js) dinamik import ile yüklenir. Node testlerinde de çalışır.
 */

export interface ExtractedPdf {
  text: string
  pages: number
}

export async function extractPdfText(data: ArrayBuffer | Uint8Array): Promise<ExtractedPdf> {
  const { getDocumentProxy, extractText } = await import('unpdf')
  const bytes = data instanceof Uint8Array ? Uint8Array.from(data) : new Uint8Array(data)
  const pdf = await getDocumentProxy(bytes)
  const result = await extractText(pdf, { mergePages: true })
  const text = Array.isArray(result.text) ? result.text.join('\n') : result.text
  return { text, pages: result.totalPages }
}
