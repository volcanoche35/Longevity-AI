import type { Metadata } from 'next'
import LabsPanel from '@/components/labs-panel'

export const metadata: Metadata = {
  title: 'Tahlillerim · LongevityAI',
  description: 'Kan tahlili sonuçlarını laboratuvarın kendi aralığıyla kaydet ve zaman içinde izle — tıbbi değerlendirme değil.',
}

export default function LabsPage() {
  return <LabsPanel />
}
