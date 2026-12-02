import type { Metadata } from 'next'
import LabsPanel from '@/components/labs-panel'
import CustomizeButton from '@/components/customize-button'

export const metadata: Metadata = {
  title: 'Tahlillerim · LongevityAI',
  description: 'Kan tahlili sonuçlarını laboratuvarın kendi aralığıyla kaydet ve zaman içinde izle — tıbbi değerlendirme değil.',
}

export default function LabsPage() {
  return <><div className="px-4 pt-4 flex justify-end"><CustomizeButton section="tracking" /></div><LabsPanel /></>
}
