'use client'

import { useEffect, useRef } from 'react'

interface Node3D {
  x: number
  y: number
  z: number
  baseX: number
  baseY: number
  baseZ: number
  vx: number
  vy: number
  radius: number
  color: string
  pulsePhase: number
  pulseSpeed: number
}

export function Hero3DScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationFrameId: number
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth)
    let height = (canvas.height = canvas.parentElement?.clientHeight || 640)

    const mouse = {
      x: width / 2,
      y: height / 2,
      targetX: width / 2,
      targetY: height / 2,
      isHovered: false,
    }

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return
      width = canvas.width = canvas.parentElement.clientWidth
      height = canvas.height = canvas.parentElement.clientHeight
    }

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouse.targetX = e.clientX - rect.left
      mouse.targetY = e.clientY - rect.top
      mouse.isHovered = true
    }

    const handleMouseLeave = () => {
      mouse.isHovered = false
    }

    window.addEventListener('resize', handleResize)
    canvas.parentElement?.addEventListener('mousemove', handleMouseMove)
    canvas.parentElement?.addEventListener('mouseleave', handleMouseLeave)

    // Generate 3D interconnected nodes representing SEO & GEO network graph
    const NODE_COUNT = 48
    const nodes: Node3D[] = []
    const colors = ['#c8ff36', '#a98aff', '#759021', '#deddd5', '#ffffff']

    for (let i = 0; i < NODE_COUNT; i++) {
      const x = (Math.random() - 0.5) * width * 1.1
      const y = (Math.random() - 0.5) * height * 1.1
      const z = Math.random() * 600 - 300
      nodes.push({
        x,
        y,
        z,
        baseX: x,
        baseY: y,
        baseZ: z,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 2.2 + 1.2,
        color: colors[Math.floor(Math.random() * colors.length)],
        pulsePhase: Math.random() * Math.PI * 2,
        pulseSpeed: 0.02 + Math.random() * 0.03,
      })
    }

    let angleX = 0
    let angleY = 0
    let scanRingRadius = 0
    let time = 0

    const render = () => {
      time += 0.015
      ctx.clearRect(0, 0, width, height)

      // Smooth mouse easing
      mouse.x += (mouse.targetX - mouse.x) * 0.05
      mouse.y += (mouse.targetY - mouse.y) * 0.05

      // 3D rotation based on mouse position
      const targetAngleY = ((mouse.x - width / 2) / width) * 0.35
      const targetAngleX = -((mouse.y - height / 2) / height) * 0.35
      angleY += (targetAngleY - angleY) * 0.04
      angleX += (targetAngleX - angleX) * 0.04

      const cosY = Math.cos(angleY + time * 0.05)
      const sinY = Math.sin(angleY + time * 0.05)
      const cosX = Math.cos(angleX)
      const sinX = Math.sin(angleX)

      const fov = 420
      const cx = width * 0.65 // centered slightly towards right hero art
      const cy = height * 0.48

      // Pulsing SEO Radar scan wave
      scanRingRadius = (scanRingRadius + 1.2) % (Math.min(width, height) * 0.6)
      const ringAlpha = Math.max(0, 1 - scanRingRadius / (Math.min(width, height) * 0.6)) * 0.15

      ctx.beginPath()
      ctx.arc(cx, cy, scanRingRadius, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(200, 255, 54, ${ringAlpha})`
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 6])
      ctx.stroke()
      ctx.setLineDash([])

      // Interactive mouse aura glow
      if (mouse.isHovered) {
        const glowGrad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 180)
        glowGrad.addColorStop(0, 'rgba(200, 255, 54, 0.08)')
        glowGrad.addColorStop(0.5, 'rgba(169, 138, 255, 0.04)')
        glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = glowGrad
        ctx.beginPath()
        ctx.arc(mouse.x, mouse.y, 180, 0, Math.PI * 2)
        ctx.fill()
      }

      // Project 3D nodes
      const projectedNodes: { px: number; py: number; scale: number; node: Node3D; alpha: number }[] = []

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]

        // Float motion
        n.x += n.vx
        n.y += n.vy
        if (Math.abs(n.x - n.baseX) > 40) n.vx *= -1
        if (Math.abs(n.y - n.baseY) > 40) n.vy *= -1

        // 3D rotation
        const x1 = n.x * cosY - n.z * sinY
        const z1 = n.z * cosY + n.x * sinY
        const y1 = n.y * cosX - z1 * sinX
        const z2 = z1 * cosX + n.y * sinX

        const scale = fov / (fov + z2 + 350)
        const px = cx + x1 * scale
        const py = cy + y1 * scale
        const alpha = Math.max(0.12, Math.min(0.85, (z2 + 300) / 600))

        projectedNodes.push({ px, py, scale, node: n, alpha })
      }

      // Draw dynamic connective 3D lines between nearest neighbors
      const MAX_DIST = 110
      for (let i = 0; i < projectedNodes.length; i++) {
        for (let j = i + 1; j < projectedNodes.length; j++) {
          const a = projectedNodes[i]
          const b = projectedNodes[j]
          const dx = a.px - b.px
          const dy = a.py - b.py
          const dist = Math.sqrt(dx * dx + dy * dy)

          if (dist < MAX_DIST) {
            const lineAlpha = (1 - dist / MAX_DIST) * 0.18 * Math.min(a.alpha, b.alpha)
            ctx.beginPath()
            ctx.moveTo(a.px, a.py)
            ctx.lineTo(b.px, b.py)
            ctx.strokeStyle = `rgba(180, 195, 140, ${lineAlpha})`
            ctx.lineWidth = 1
            ctx.stroke()
          }
        }
      }

      // Draw nodes with glowing core and pulse
      for (const p of projectedNodes) {
        const { px, py, scale, node: n, alpha } = p
        n.pulsePhase += n.pulseSpeed
        const pulse = 1 + Math.sin(n.pulsePhase) * 0.25
        const r = Math.max(1, n.radius * scale * pulse)

        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fillStyle = n.color
        ctx.globalAlpha = alpha
        ctx.shadowBlur = n.color === '#c8ff36' || n.color === '#a98aff' ? 8 : 0
        ctx.shadowColor = n.color
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.globalAlpha = 1.0
      }

      animationFrameId = requestAnimationFrame(render)
    }

    render()

    return () => {
      cancelAnimationFrame(animationFrameId)
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-0 h-full w-full opacity-70 transition-opacity duration-700"
      aria-hidden="true"
    />
  )
}
