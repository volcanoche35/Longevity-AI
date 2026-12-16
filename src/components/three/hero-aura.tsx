'use client'

/**
 * Bugün hero'sunun "yaşayan" arka planı — three.js (@react-three/fiber) aura shader'ı.
 *
 * Yalnız Bugün ekranında, next/dynamic({ ssr: false }) ile yüklenir; ilk bundle'a girmez.
 * Zarif düşme yolları (hero her durumda token'lı CSS degradesiyle şık kalır):
 *  - WebGL bağlamı yoksa / R3F hata verirse / bağlam kaybolursa → hiç çizmez (null).
 *  - prefers-reduced-motion: reduce → uReduced=1, uTime sabit, tek kare (frameloop "demand").
 *  - Sekme gizli (document.hidden) ya da hero ekran dışında (IntersectionObserver)
 *    → frameloop "demand" (çizim durur); dönünce "always".
 * Renkler CSS token'larından (getComputedStyle) okunur; tema (data-theme) değişince
 * MutationObserver ile yeniden okunur. Katman dekoratiftir (aria-hidden).
 */

import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { AURA_FRAGMENT, AURA_VERTEX } from '@/lib/three/aura-shader'
import {
  AURA_MAX_ALPHA,
  boolUniform,
  lerp,
  parallaxTarget,
  progressUniform,
  resolveThreeColors,
  toneVar,
  type ThreeColors,
} from '@/lib/three/palette'
import type { DayTone } from '@/lib/today'
import type { ShaderMaterial } from 'three'

interface HeroAuraProps {
  tone: DayTone
  /** 0–100 ilerleme halkası yüzdesi */
  percent: number
}

/* ── tarayıcı durumları (React dışı abonelikler) ── */

let webglSupport: boolean | null = null
function hasWebGL(): boolean {
  if (webglSupport !== null) return webglSupport
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null
    webglSupport = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webglSupport = false
  }
  return webglSupport
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
function subscribeReduced(callback: () => void): () => void {
  const mq = window.matchMedia(REDUCED_QUERY)
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}
const reducedSnapshot = () => window.matchMedia(REDUCED_QUERY).matches

function subscribeVisibility(callback: () => void): () => void {
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}
const pageVisibleSnapshot = () => !document.hidden

/** data-theme (ve sistem teması) değişince renkleri yeniden okumak için abonelik. */
function subscribeTheme(callback: () => void): () => void {
  const observer = new MutationObserver(callback)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] })
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', callback)
  return () => {
    observer.disconnect()
    mq.removeEventListener('change', callback)
  }
}

const serverFalse = () => false
const serverTrue = () => true
const serverEmpty = () => ''

/* ── R3F hata sınırı: sahne çökerse hero CSS degradesiyle kalır ── */

class AuraBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/* ── sahne: tam kaplayan 2x2 düzlem + shader ── */

interface PlaneProps {
  colors: ThreeColors
  progress: number
  reduced: boolean
  pointer: React.RefObject<[number, number]>
}

const STILL_TIME = 12

/* Uniform yazımı bileşen dışında: materyal three nesnesidir (React durumu değil). */
function syncUniforms(
  mat: ShaderMaterial | null,
  next: { colors: ThreeColors; progress: number; reduced: boolean; aspect: number },
): void {
  const u = mat?.uniforms
  if (!u) return
  u.uColorA.value = next.colors.a
  u.uColorB.value = next.colors.b
  u.uProgress.value = next.progress
  u.uReduced.value = boolUniform(next.reduced)
  u.uAspect.value = next.aspect
  if (next.reduced) {
    u.uTime.value = STILL_TIME
    u.uPointer.value = [0, 0]
  }
}

/** Bir kare ilerlet: zaman + paralaksın hedefe yumuşak (lerp) oturması. */
function advanceUniforms(mat: ShaderMaterial | null, delta: number, target: [number, number]): void {
  const u = mat?.uniforms
  if (!u) return
  u.uTime.value += Math.min(delta, 0.05)
  const [px, py] = u.uPointer.value as [number, number]
  u.uPointer.value = [lerp(px, target[0], 0.04), lerp(py, target[1], 0.04)]
}

function AuraPlane({ colors, progress, reduced, pointer }: PlaneProps) {
  const viewport = useThree(state => state.size)
  const invalidate = useThree(state => state.invalidate)
  const material = useRef<ShaderMaterial>(null)
  // İlk uniform değerleri bir kez kurulur; sonraki güncellemeler materyalin kendi
  // uniform nesnesine (ref) yazılır — React render'ını tetiklemez.
  const [initialUniforms] = useState(() => ({
    uTime: { value: STILL_TIME },
    uProgress: { value: 0 },
    uPointer: { value: [0, 0] as [number, number] },
    uReduced: { value: 0 },
    uColorA: { value: [0, 0, 0] as number[] },
    uColorB: { value: [0, 0, 0] as number[] },
    uAspect: { value: 1 },
    uMaxAlpha: { value: AURA_MAX_ALPHA },
  }))

  // Prop değişince uniform'ları güncelle ve "demand" modda tek kare iste.
  useEffect(() => {
    syncUniforms(material.current, {
      colors,
      progress,
      reduced,
      aspect: viewport.height > 0 ? viewport.width / viewport.height : 1,
    })
    invalidate()
  }, [colors, progress, reduced, viewport, invalidate])

  useFrame((_, delta) => {
    if (!reduced) advanceUniforms(material.current, delta, pointer.current)
  })

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={material}
        uniforms={initialUniforms}
        vertexShader={AURA_VERTEX}
        fragmentShader={AURA_FRAGMENT}
        transparent
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  )
}

/* ── dış bileşen ── */

export default function HeroAura({ tone, percent }: HeroAuraProps) {
  // ssr:false ile yüklenir → ilk render zaten istemcide; webgl testi bir kez yapılır ve önbelleğe alınır.
  const [supported] = useState(hasWebGL)
  const [failed, setFailed] = useState(false)
  const [inView, setInView] = useState(true)
  const hostRef = useRef<HTMLDivElement>(null)
  const pointer = useRef<[number, number]>([0, 0])

  const reduced = useSyncExternalStore(subscribeReduced, reducedSnapshot, serverTrue)
  const pageVisible = useSyncExternalStore(subscribeVisibility, pageVisibleSnapshot, serverFalse)

  const themeSnapshot = useCallback(() => {
    const root = document.documentElement
    const style = getComputedStyle(root)
    const theme = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
    return `${theme}|${style.getPropertyValue('--primary').trim()}|${style.getPropertyValue(toneVar(tone)).trim()}`
  }, [tone])
  const themeKey = useSyncExternalStore(subscribeTheme, themeSnapshot, serverEmpty)
  const colors = useMemo(() => {
    const [theme, primary, toneColor] = themeKey.split('|')
    return resolveThreeColors({ primary, tone: toneColor }, { theme: theme === 'dark' ? 'dark' : 'light', tone })
  }, [themeKey, tone])

  // Ekran dışında çizme; işaretçi paralaksı hero kartının tamamından okunur
  // (aura içeriğin altında kaldığı için olaylar ebeveyn karttan dinlenir).
  useEffect(() => {
    const host = hostRef.current
    const card = host?.parentElement
    if (!host || !card) return
    const io = new IntersectionObserver(entries => setInView(entries.some(entry => entry.isIntersecting)))
    io.observe(host)
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pointer.current = parallaxTarget(event.clientX, event.clientY, card.getBoundingClientRect())
    }
    const onLeave = () => { pointer.current = [0, 0] }
    card.addEventListener('pointermove', onMove)
    card.addEventListener('pointerleave', onLeave)
    return () => {
      io.disconnect()
      card.removeEventListener('pointermove', onMove)
      card.removeEventListener('pointerleave', onLeave)
    }
  }, [supported, failed])

  if (!supported || failed) return null

  const animate = !reduced && pageVisible && inView
  return (
    <div ref={hostRef} className="dv-aura" aria-hidden="true">
      <AuraBoundary onError={() => setFailed(true)}>
        <Canvas
          className="dv-aura-canvas"
          dpr={[1, 1.5]}
          flat
          gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
          frameloop={animate ? 'always' : 'demand'}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', () => setFailed(true), { once: true })
          }}
        >
          <AuraPlane colors={colors} progress={progressUniform(percent)} reduced={reduced} pointer={pointer} />
        </Canvas>
      </AuraBoundary>
    </div>
  )
}
