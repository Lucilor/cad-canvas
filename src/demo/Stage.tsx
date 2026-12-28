import { useId, type RefObject } from 'react'
import type { CadSelectionMode } from '../index'
import type { Coordinates, PillState } from './useCadDemo'
import { FitIcon, ZoomInIcon, ZoomOutIcon } from './icons'

interface StageProps {
  hostRef: RefObject<HTMLDivElement | null>
  pill: PillState
  coordinates: Coordinates
  zoomPercent: number
  objectSnapEnabled: boolean
  orthoEnabled: boolean
  selectionMode: CadSelectionMode
  onToggleObjectSnap(): void
  onToggleOrtho(): void
  onToggleSelectionMode(): void
  errorMessage: string | null
  onZoomIn(): void
  onZoomOut(): void
  onFit(): void
}

const toolbarButton =
  'grid h-7.5 w-7.75 place-items-center rounded-[7px] border-0 bg-transparent p-0 text-[#a9bdd2] transition-[background-color,color,transform] duration-180 hover:bg-[rgba(94,180,226,0.13)] hover:text-[#edf9ff] active:scale-[0.94]'

const kbd =
  'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-[rgba(146,176,208,0.18)] bg-[rgba(19,31,46,0.85)] px-1.5 font-mono text-[9.5px] leading-none font-medium text-[#aac1d8] shadow-[0_1px_0_rgba(0,0,0,0.25)]'

const hintSpan = 'inline-flex items-center gap-1.5 whitespace-nowrap'

const coordValue = 'min-w-12 text-right text-[#b9d3ea] max-[560px]:min-w-9.5'

export function Stage({
  hostRef,
  pill,
  coordinates,
  zoomPercent,
  objectSnapEnabled,
  orthoEnabled,
  selectionMode,
  onToggleObjectSnap,
  onToggleOrtho,
  onToggleSelectionMode,
  errorMessage,
  onZoomIn,
  onZoomOut,
  onFit,
}: StageProps) {
  const hintId = useId()
  return (
    <section
      aria-label="CadCanvas 交互演示"
      className="relative h-full min-h-0 min-w-0 self-stretch overflow-hidden rounded-[20px] border border-[rgba(140,180,216,0.16)] bg-[#0b111a] shadow-[0_24px_70px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.04)] max-[920px]:h-[clamp(380px,64vw,620px)] max-[920px]:flex-none max-[920px]:w-full max-[560px]:h-[clamp(350px,92vw,430px)] max-[560px]:rounded-[18px]"
    >
      <div
        ref={hostRef}
        role="group"
        tabIndex={0}
        aria-label="CAD 交互图纸"
        aria-describedby={hintId}
        className="absolute inset-0 z-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400"
      />

      <p
        id={hintId}
        className="pointer-events-none absolute top-16 right-4 left-4 z-2 m-0 w-fit max-w-[calc(100%-2rem)] rounded-md bg-[#0b1725]/90 px-2 py-1 text-[11px] leading-snug text-[#b9d3ea]"
      >
        先选中，再拖夹点；线段端点拉伸，中点平移。拖夹点时按住 Shift 临时正交。
      </p>

      <div className="pointer-events-none absolute top-3.75 right-4 left-4 z-2 flex items-start justify-between gap-3 max-[560px]:top-3 max-[560px]:right-3 max-[560px]:left-3">
        <div className="inline-flex h-7.5 max-w-full min-w-0 items-center gap-2 rounded-lg border border-[rgba(141,180,214,0.13)] bg-[rgba(8,15,24,0.7)] px-2.75 font-mono text-[9.5px] leading-none font-semibold tracking-[0.11em] whitespace-nowrap text-[#8ea5bd] backdrop-blur-[10px] max-[560px]:max-w-[calc(100%-122px)] max-[560px]:overflow-hidden max-[560px]:px-2 max-[560px]:text-[8.5px] max-[560px]:tracking-[0.07em]">
          <span
            aria-hidden="true"
            className="block size-1.25 flex-none rounded-full bg-[#55d6ff] shadow-[0_0_8px_#55d6ff]"
          />
          <span className="truncate">FLANGE-01 / DEMO DRAWING</span>
        </div>

        <div
          role="toolbar"
          aria-label="视图控制"
          className="pointer-events-auto flex flex-none items-center gap-0.5 rounded-[11px] border border-[rgba(141,180,214,0.16)] bg-[rgba(8,15,24,0.76)] p-1 shadow-[0_10px_24px_rgba(0,0,0,0.25)] backdrop-blur-md"
        >
          <button
            type="button"
            aria-label="放大"
            title="放大 (+)"
            className={toolbarButton}
            onClick={onZoomIn}
          >
            <ZoomInIcon className="size-4 stroke-[1.7]" />
          </button>
          <button
            type="button"
            aria-label="缩小"
            title="缩小 (-)"
            className={toolbarButton}
            onClick={onZoomOut}
          >
            <ZoomOutIcon className="size-4 stroke-[1.7]" />
          </button>
          <span
            aria-hidden="true"
            className="mx-0.5 block h-4.25 w-px bg-[rgba(148,176,208,0.15)]"
          />
          <button
            type="button"
            aria-label="适应画布"
            title="适应画布 (F)"
            className={toolbarButton}
            onClick={onFit}
          >
            <FitIcon className="size-4 stroke-[1.7]" />
          </button>
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none absolute bottom-14 left-1/2 z-2 max-w-[calc(100%-36px)] -translate-x-1/2 translate-y-1 overflow-hidden text-ellipsis whitespace-nowrap rounded-full border border-[rgba(109,209,244,0.28)] bg-[rgba(8,17,27,0.82)] px-2.75 py-1.5 font-mono text-[10.5px] leading-[1.3] font-medium text-[#dcf5ff] opacity-0 shadow-[0_8px_22px_rgba(0,0,0,0.24)] backdrop-blur-[10px] transition-[opacity,transform] duration-140 ${
          pill.visible ? 'translate-y-0 opacity-100' : ''
        }`}
      >
        {pill.text}
      </div>

      <div className="pointer-events-none absolute right-4 bottom-3.5 left-4 z-2 flex items-center justify-between gap-3 max-[560px]:right-3 max-[560px]:bottom-2.5 max-[560px]:left-3 max-[560px]:gap-2">
        <div
          aria-label="光标 CAD 坐标"
          className="inline-flex h-7.5 min-w-0 items-center gap-1.5 rounded-lg border border-[rgba(141,180,214,0.13)] bg-[rgba(8,15,24,0.7)] px-2.5 font-mono text-[11px] leading-none font-medium whitespace-nowrap text-[#cfe1f2] tabular-nums backdrop-blur-[10px] max-[560px]:gap-1 max-[560px]:px-2 max-[560px]:text-[10px]"
        >
          <span className="text-[9.5px] tracking-[0.08em] text-[#5e7894]">
            X
          </span>
          <span id="coord-x" className={coordValue}>
            {coordinates.x}
          </span>
          <span className="text-[#3f556d]">/</span>
          <span className="text-[9.5px] tracking-[0.08em] text-[#5e7894]">
            Y
          </span>
          <span id="coord-y" className={coordValue}>
            {coordinates.y}
          </span>
          <span className="ml-0.5 text-[9.5px] tracking-wider text-[#5e7894] max-[560px]:hidden">
            mm
          </span>
        </div>

        <div
          role="group"
          aria-label="绘图辅助"
          className="pointer-events-auto flex flex-none items-center gap-1"
        >
          {(
            [
              ['F3', '捕捉', objectSnapEnabled, onToggleObjectSnap],
              ['F8', '正交', orthoEnabled, onToggleOrtho],
            ] as const
          ).map(([key, label, enabled, toggle]) => (
            <button
              key={key}
              type="button"
              aria-pressed={enabled}
              aria-keyshortcuts={key}
              onClick={toggle}
              className={`rounded-md border px-2 py-1 text-[11px] whitespace-nowrap ${enabled ? 'border-sky-400 bg-[#12354a] text-sky-100' : 'border-slate-600 bg-[#0b1725] text-slate-300'}`}
            >
              <kbd>{key}</kbd> {label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={selectionMode === 'multiple'}
            title={
              selectionMode === 'multiple'
                ? '当前：多选，新选择的实体累加到已选实体'
                : '当前：单选，新选择的实体会替换已选实体'
            }
            onClick={onToggleSelectionMode}
            className={`rounded-md border px-2 py-1 text-[11px] whitespace-nowrap ${selectionMode === 'multiple' ? 'border-sky-400 bg-[#12354a] text-sky-100' : 'border-slate-600 bg-[#0b1725] text-slate-300'}`}
          >
            <kbd>选择</kbd> 多选
          </button>
        </div>

        <div
          aria-hidden="true"
          className="hidden items-center gap-4 text-[11px] whitespace-nowrap text-[#7389a0] min-[1380px]:flex"
        >
          <span className={hintSpan}>
            <kbd className={kbd}>右键</kbd> 菜单
          </span>
          <span className={hintSpan}>
            <kbd className={kbd}>空白拖动</kbd> 框选
          </span>
          <span className={hintSpan}>
            <kbd className={kbd}>中键</kbd> 拖拽平移
          </span>
          <span className={hintSpan}>
            <kbd className={kbd}>滚轮</kbd> 缩放
          </span>
        </div>

        <div
          aria-label="当前缩放"
          className="inline-flex h-7.5 flex-none items-center gap-1.75 rounded-lg border border-[rgba(141,180,214,0.13)] bg-[rgba(8,15,24,0.7)] px-2.5 font-mono text-[11px] leading-none font-medium whitespace-nowrap text-[#92a9c0] tabular-nums backdrop-blur-[10px] max-[560px]:px-2 max-[560px]:text-[10px]"
        >
          <span
            aria-hidden="true"
            className="block size-1.25 flex-none rounded-full bg-[#45d6ff] shadow-[0_0_9px_rgba(69,214,255,0.8)]"
          />
          <span>缩放</span>
          <strong className="min-w-8.5 text-right font-semibold text-[#e9f5fe]">
            {zoomPercent}%
          </strong>
        </div>
      </div>

      {errorMessage !== null ? (
        <div
          role="alert"
          className="absolute inset-0 z-5 grid place-content-center gap-2 bg-[#0a111b] p-6 text-center text-[#fecaca]"
        >
          <strong className="text-lg">无法初始化 CadCanvas</strong>
          <span className="text-[13px] text-[#94a3b8]">{errorMessage}</span>
        </div>
      ) : null}
    </section>
  )
}
