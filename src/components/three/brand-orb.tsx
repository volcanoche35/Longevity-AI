'use client'

/**
 * Yan menüde (≥1024px) canlı marka orb'u — 36px <canvas>, dekoratif (aria-hidden).
 *
 * `three` statik import EDİLMEZ: mount sonrası requestIdleCallback (yoksa setTimeout)
 * ile dinamik import('three') yüklenir; ilk bundle'a girmez. Sahne düşük maliyetli:
 * yavaş dönen, hafif "nefes alan" yumuşak ışıklı ikosahedron (standart materyal + iki ışık).
 *
 * Düşme yolları: <1024px, prefers-reduced-motion, WebGL/three yüklenemezse → hiç
 * çizilmez; yanındaki statik SVG marka (BrandMark) görünür kalır. Orb hazır olunca
 * `data-orb="ready"` ile SVG CSS'te gizlenir. Sekme gizliyken döngü durur. Unmount'ta
 * geometri/materyal/renderer dispose + forceContextLoss.
 */

import { useEffect, useRef } from 'react'
import { ORB_LIGHT, parseCssColor, type RGB } from '@/lib/three/palette'

const DESKTOP_QUERY = '(min-width: 1024px)'
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
const SIZE = 36

function cssColor(name: string): RGB | null {
  return parseCssColor(getComputedStyle(document.documentElement).getPropertyValue(name))
}

export default function BrandOrb() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const tile = canvas?.parentElement
    if (!canvas || !tile) return
    if (!window.matchMedia(DESKTOP_QUERY).matches || window.matchMedia(REDUCED_QUERY).matches) return

    let disposed = false
    let cleanup: (() => void) | null = null

    const start = async () => {
      let THREE: typeof import('three')
      try {
        THREE = await import('three')
      } catch {
        return
      }
      if (disposed) return

      let renderer: import('three').WebGLRenderer
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
      } catch {
        return // WebGL yok → statik SVG kalır
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(SIZE, SIZE, false)

      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10)
      camera.position.set(0, 0, 3.4)

      const geometry = new THREE.IcosahedronGeometry(0.78, 2)
      const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 })
      const mesh = new THREE.Mesh(geometry, material)
      scene.add(mesh)

      const hemi = new THREE.HemisphereLight()
      const key = new THREE.DirectionalLight()
      key.position.set(1.4, 1.8, 2.2)
      scene.add(hemi, key)

      const applyColors = () => {
        const [lr, lg, lb] = ORB_LIGHT
        const primary = cssColor('--primary')
        const soft = cssColor('--primary-soft')
        if (primary) material.color.setRGB(primary[0], primary[1], primary[2], THREE.SRGBColorSpace)
        hemi.color.setRGB(lr, lg, lb, THREE.SRGBColorSpace)
        if (soft) hemi.groundColor.setRGB(soft[0], soft[1], soft[2], THREE.SRGBColorSpace)
        hemi.intensity = 1.6
        key.color.setRGB(lr, lg, lb, THREE.SRGBColorSpace)
        key.intensity = 1.8
      }
      applyColors()
      const themeObserver = new MutationObserver(applyColors)
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

      let frame = 0
      const loop = (time: number) => {
        const t = time / 1000
        mesh.rotation.y = t * 0.35
        mesh.rotation.x = Math.sin(t * 0.25) * 0.25
        mesh.scale.setScalar(1 + Math.sin(t * 0.9) * 0.035) // yavaş "nefes"
        renderer.render(scene, camera)
        frame = window.requestAnimationFrame(loop)
      }
      const play = () => {
        window.cancelAnimationFrame(frame)
        if (!document.hidden) frame = window.requestAnimationFrame(loop)
      }
      document.addEventListener('visibilitychange', play)
      play()
      tile.dataset.orb = 'ready'

      cleanup = () => {
        window.cancelAnimationFrame(frame)
        document.removeEventListener('visibilitychange', play)
        themeObserver.disconnect()
        delete tile.dataset.orb
        geometry.dispose()
        material.dispose()
        renderer.dispose()
        renderer.forceContextLoss()
      }
    }

    // Boşta yükle (Safari'de requestIdleCallback yok → setTimeout).
    const hasIdle = typeof window.requestIdleCallback === 'function'
    const idleId = hasIdle ? window.requestIdleCallback(() => void start(), { timeout: 2000 }) : 0
    const timerId = hasIdle ? 0 : window.setTimeout(() => void start(), 600)

    return () => {
      disposed = true
      if (hasIdle) window.cancelIdleCallback(idleId)
      else window.clearTimeout(timerId)
      cleanup?.()
    }
  }, [])

  return <canvas ref={canvasRef} className="nav-brand-orb" width={SIZE} height={SIZE} aria-hidden="true" />
}
