import { useLayoutEffect, useRef, useState } from 'react'
import type { CadDemoModel } from './useCadDemo'
import { useDemoText } from './locale'
import './CanvasHud.css'

export interface CanvasHudModules {
  drawingInfo: boolean
  hints: boolean
  feedback: boolean
  drafting: boolean
}

const hintLines = [
  '先选中，再拖动夹点；按住 Shift 临时正交。',
  '滚轮缩放 · 中键平移 · 空白处拖动框选 · 右键菜单',
]
export const CAD_HUD_HINT = hintLines.join(' ')

interface Box {
  x: number
  y: number
  w: number
  h: number
}
interface HudSize {
  width: number
  height: number
  dpr: number
  coarse: boolean
}
interface Control {
  id: string
  label: string
  shortcut: string
  pressed?: boolean
  action: () => void
  box: Box
}

function layoutHud(
  { width, height, coarse }: HudSize,
  modules: CanvasHudModules,
) {
  const compact = width < 540
  const m = compact ? 10 : 16
  const gap = compact ? 6 : 9
  const target = coarse ? 44 : 34
  const h = target + 6
  const y = height - m - h
  const draftCell = Math.min(compact ? 60 : 71, (width - 2 * m - 6) / 2)
  const draftWidth = draftCell * 2 + 6
  const draft =
    modules.drafting && draftCell >= 44 && y >= m
      ? { x: Math.round((width - draftWidth) / 2), y, w: draftWidth, h }
      : null
  const feedbackBottom = (draft?.y ?? height - m) - gap
  return {
    m,
    draft,
    feedbackBottom,
    target,
    draftCell,
  }
}

const ink = '#f0f5fc'
const muted = '#b7c5d7'
const accent = '#7ebcff'
const sans =
  'system-ui, "Segoe UI", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif'
const mono = '"Cascadia Code", "SFMono-Regular", Consolas, monospace'

function card(
  ctx: CanvasRenderingContext2D,
  { x, y, w, h }: Box,
  fill = '#232932',
  border = '#4d5968',
  radius = 7,
) {
  ctx.beginPath()
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, radius)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = border
  ctx.lineWidth = 1
  ctx.stroke()
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  color: string,
  font: string,
  align: CanvasTextAlign = 'left',
  maxWidth?: number,
) {
  ctx.fillStyle = color
  ctx.font = font
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (maxWidth === undefined) ctx.fillText(value, x, y)
  else ctx.fillText(value, x, y, maxWidth)
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(x, y, 3, 0, Math.PI * 2)
  ctx.fill()
}

function wrap(
  ctx: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
  font: string,
) {
  ctx.font = font
  const lines: string[] = []
  let line = ''
  // Keep Latin words together; allow CJK text to break between glyphs.
  for (const token of value.match(/[\x21-\x7e]+|[^\x21-\x7e]/gu) ?? []) {
    for (const part of ctx.measureText(token).width > maxWidth
      ? Array.from(token)
      : [token]) {
      if (line && ctx.measureText(line + part).width > maxWidth) {
        lines.push(line.trimEnd())
        line = ''
      }
      if (line || part.trim()) line += part
    }
  }
  if (line) lines.push(line.trimEnd())
  return lines
}

function paintControl(
  ctx: CanvasRenderingContext2D,
  control: Control,
  hover: boolean,
) {
  const { x, y, w, h } = control.box
  if (control.pressed || hover)
    card(
      ctx,
      { x: x + 1, y: y + 1, w: w - 2, h: h - 2 },
      control.pressed ? '#18589b' : '#344252',
      control.pressed ? '#63adfa' : '#597085',
      5,
    )
  const cx = x + w / 2
  const cy = y + h / 2
  text(
    ctx,
    control.shortcut,
    cx - 14,
    cy,
    control.pressed ? '#d2e9ff' : accent,
    `600 9px ${mono}`,
    'center',
  )
  text(
    ctx,
    control.label,
    x + w * 0.66,
    cy,
    ink,
    `550 11px ${sans}`,
    'center',
    w * 0.54,
  )
}

interface CanvasHudProps {
  demo: CadDemoModel
  modules: CanvasHudModules
  hintId?: string
}

export function CanvasHud({ demo, modules, hintId }: CanvasHudProps) {
  const t = useDemoText()
  const title = t('FLANGE-01 / 示例图纸', 'FLANGE-01 / DEMO DRAWING')
  const localizedHints = [
    t(
      hintLines[0],
      'Select an entity, then drag a grip. Hold Shift for temporary ortho.',
    ),
    t(
      hintLines[1],
      'Scroll to zoom · Middle-drag to pan · Drag empty space to select · Right-click for commands',
    ),
  ]
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<HudSize>({
    width: 0,
    height: 0,
    dpr: 1,
    coarse: false,
  })
  const [hover, setHover] = useState<string | null>(null)
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const pointer = matchMedia('(pointer: coarse)')
    let ratioQuery: MediaQueryList | undefined
    let priorDpr = 0
    const update = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const coarse = pointer.matches
      if (dpr !== priorDpr) {
        ratioQuery?.removeEventListener('change', update)
        priorDpr = dpr
        ratioQuery = matchMedia(`(resolution: ${dpr}dppx)`)
        ratioQuery.addEventListener('change', update)
      }
      setSize((old) =>
        old.width === width &&
        old.height === height &&
        old.dpr === dpr &&
        old.coarse === coarse
          ? old
          : { width, height, dpr, coarse },
      )
    }
    const observer = new ResizeObserver(update)
    observer.observe(canvas)
    pointer.addEventListener('change', update)
    update()
    return () => {
      observer.disconnect()
      pointer.removeEventListener('change', update)
      ratioQuery?.removeEventListener('change', update)
    }
  }, [])

  const { width, height, dpr } = size
  const { m, draft, feedbackBottom, target, draftCell } = layoutHud(
    size,
    modules,
  )
  const { actions, pill } = demo
  const drafting: Control[] = []
  if (draft) {
    const box = (i: number) => ({
      x: draft.x + 3 + i * draftCell,
      y: draft.y + 3,
      w: draftCell,
      h: target,
    })
    drafting.push(
      {
        id: 'snap',
        label: t('捕捉', 'Snap'),
        shortcut: 'F3',
        pressed: demo.objectSnapEnabled,
        action: () => actions?.toggleObjectSnap(),
        box: box(0),
      },
      {
        id: 'ortho',
        label: t('正交', 'Ortho'),
        shortcut: 'F8',
        pressed: demo.orthoEnabled,
        action: () => actions?.toggleOrtho(),
        box: box(1),
      },
    )
  }

  // Screen-space backing store: CAD image exports capture only the drawing.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !width || !height) return
    const pixelWidth = Math.round(width * dpr)
    const pixelHeight = Math.round(height * dpr)
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const available = width - 2 * m
    if (available < 32) return
    let top = m
    if (modules.drawingInfo) {
      const w = Math.min(232, available)
      card(ctx, { x: m, y: top, w, h: 30 })
      dot(ctx, m + 13, top + 15)
      text(
        ctx,
        title,
        m + 23,
        top + 15,
        ink,
        `600 11px ${mono}`,
        'left',
        w - 31,
      )
      top += 37
    }
    if (modules.hints) {
      const w = Math.min(318, available)
      const font = `500 11px ${sans}`
      const lines = localizedHints.flatMap((line) =>
        wrap(ctx, line, w - 24, font),
      )
      card(ctx, { x: m, y: top, w, h: 16 + lines.length * 16 })
      lines.forEach((line, i) =>
        text(ctx, line, m + 12, top + 16 + i * 16, i === 0 ? ink : muted, font),
      )
    }
    if (draft) card(ctx, draft)
    for (const control of drafting)
      paintControl(ctx, control, hover === control.id)
    if (modules.feedback && pill.visible && pill.text) {
      const max = Math.min(480, available)
      const font = `550 12px ${sans}`
      const lines = wrap(ctx, pill.text, Math.max(20, max - 34), font)
      const w = Math.min(
        max,
        Math.max(0, ...lines.map((line) => ctx.measureText(line).width)) + 34,
      )
      const h = 14 + lines.length * 17
      const x = Math.round((width - w) / 2)
      const y = feedbackBottom - h
      card(ctx, { x, y, w, h })
      dot(ctx, x + 12, y + 15)
      lines.forEach((line, i) =>
        text(ctx, line, x + 21, y + 15 + i * 17, ink, font),
      )
    }
  })

  const renderControl = (control: Control) => (
    <button
      key={control.id}
      type="button"
      className="canvas-hud__control"
      style={{
        left: control.box.x,
        top: control.box.y,
        width: control.box.w,
        height: control.box.h,
      }}
      aria-label={control.label}
      title={`${control.label} (${control.shortcut})`}
      aria-keyshortcuts={control.shortcut}
      aria-pressed={control.pressed}
      disabled={!actions}
      onClick={control.action}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') setHover(control.id)
      }}
      onPointerLeave={() => setHover(null)}
    />
  )

  // Keep continuous hover and drag telemetry readable without announcing it
  // on every pointer update. Only discrete action feedback is live.
  const passiveFeedback = /^(悬停|拖动中) · /.test(pill.text)

  return (
    <div className="canvas-hud">
      <canvas
        className="canvas-hud__surface"
        ref={canvasRef}
        aria-hidden="true"
      />
      {modules.drawingInfo && (
        <span className="canvas-hud__reader">{title}</span>
      )}
      {modules.hints && (
        <span className="canvas-hud__reader" id={hintId}>
          {localizedHints.join(' ')}
        </span>
      )}
      <span className="canvas-hud__reader" role="status">
        {modules.feedback && pill.visible && !passiveFeedback ? pill.text : ''}
      </span>
      {modules.feedback && pill.visible && passiveFeedback && (
        <span className="canvas-hud__reader">{pill.text}</span>
      )}
      {draft && (
        <div role="group" aria-label={t('绘图辅助', 'Drafting aids')}>
          {drafting.map(renderControl)}
        </div>
      )}
    </div>
  )
}
