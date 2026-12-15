import type { Metadata } from "next"
import "./globals.css"
import AppShell from "./app-shell"
import { LEGACY_DARK } from "@/lib/themes"

export const metadata: Metadata = {
  title: "LongevityAI",
  description: "AI destekli kişisel takviye asistanı",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <head>
        {/* Erken tema: boyamadan önce data-theme. Eski 10 temalık id'ler normalizeThemeId ile aynı eşlemeyle
            light/dark'a düşer (test-themes.cjs denetler). Sabit metin; kullanıcı girdisi HTML'e yazılmaz. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('biotrack.theme.v1');if(t){t=t==='dark'||${JSON.stringify(LEGACY_DARK)}.indexOf(t)>=0?'dark':'light';document.documentElement.setAttribute('data-theme',t);}}catch(e){}` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
