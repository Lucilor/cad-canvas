import type { LayerRow } from './useCadDemo'
import { EyeIcon, LockIcon } from './icons'
import {
  layerButton,
  layerButtonIdle,
  sectionHead,
  sectionHeading,
  sectionKicker,
  textButton,
} from './styles'

interface LayerPanelProps {
  layers: LayerRow[]
  allHidden: boolean
  onToggleAll(): void
  onToggleColor(layerId: string): void
  onToggleLock(layerId: string): void
  onToggleVisibility(layerId: string): void
}

export function LayerPanel({
  layers,
  allHidden,
  onToggleAll,
  onToggleColor,
  onToggleLock,
  onToggleVisibility,
}: LayerPanelProps) {
  return (
    <section aria-labelledby="layer-heading">
      <div className={`${sectionHead} mb-2`}>
        <div>
          <p className={sectionKicker}>DEMO DRAWING</p>
          <h2 id="layer-heading" className={sectionHeading}>
            图层
          </h2>
        </div>
        <button type="button" className={textButton} onClick={onToggleAll}>
          {allHidden ? '全部显示' : '全部隐藏'}
        </button>
      </div>

      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 max-[920px]:grid max-[920px]:grid-cols-2 max-[920px]:gap-1.75 max-[560px]:grid-cols-1">
        {layers.map((layer) => (
          <li
            key={layer.name}
            data-layer-row={layer.name}
            data-visible={layer.visible}
            data-locked={layer.locked}
            className="flex w-full min-w-0 items-stretch gap-1"
          >
            <button
              type="button"
              aria-label={`切换图层 ${layer.label} 的颜色`}
              title="切换图层颜色（ACI / RGB）"
              onClick={() => onToggleColor(layer.name)}
              className={`${layerButton} ${layerButtonIdle} w-9 ${layer.visible ? '' : 'opacity-[0.62]'}`}
            >
              <span
                aria-hidden="true"
                className={`relative grid size-6 flex-none place-items-center rounded-[7px] border transition-opacity duration-180 ${layer.visible ? '' : 'opacity-40'}`}
                style={{
                  borderColor: `color-mix(in srgb, ${layer.colorHex} 30%, transparent)`,
                  backgroundColor: `color-mix(in srgb, ${layer.colorHex} 12%, transparent)`,
                }}
              >
                <span
                  className="block size-1.75 rounded-full"
                  style={{
                    backgroundColor: layer.colorHex,
                    boxShadow: `0 0 12px color-mix(in srgb, ${layer.colorHex} 60%, transparent)`,
                  }}
                />
              </span>
            </button>

            <button
              type="button"
              aria-pressed={layer.visible}
              aria-label={`${layer.visible ? '隐藏' : '显示'}图层 ${layer.label}`}
              title={layer.visible ? '隐藏图层' : '显示图层'}
              onClick={() => onToggleVisibility(layer.name)}
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-[10px] px-1.75 py-1.25 pl-2.25 text-left transition-[border-color,background-color,transform] duration-180 active:translate-y-px ${
                layer.visible
                  ? 'border border-[rgba(148,176,208,0.09)] bg-[rgba(15,25,38,0.5)] hover:border-[rgba(109,209,244,0.27)] hover:bg-[rgba(18,32,48,0.76)]'
                  : 'border border-[rgba(148,176,208,0.06)] bg-[rgba(11,19,29,0.32)]'
              }`}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={`text-[12.5px] leading-[1.28] font-semibold transition-colors duration-180 ${layer.visible ? 'text-[#dce8f3]' : 'text-[#6e8298]'}`}
                >
                  {layer.label}
                </span>
                <span
                  className={`overflow-hidden font-mono text-[10px] leading-[1.35] font-medium text-ellipsis whitespace-nowrap transition-colors duration-180 ${layer.visible ? 'text-[#71869d]' : 'text-[#46586c]'}`}
                >
                  {layer.meta}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative grid h-6 w-5.5 flex-none place-items-center transition-colors duration-180 ${layer.visible ? 'text-[#8ba2b9]' : 'text-[#4d6075]'}`}
              >
                <EyeIcon className="size-4 stroke-[1.5]" />
                {layer.visible ? null : (
                  <span className="absolute block h-[1.5px] w-4.25 rotate-[-42deg] rounded-xs bg-[#61758d]" />
                )}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={layer.locked}
              aria-label={`${layer.locked ? '解锁' : '锁定'}图层 ${layer.label}`}
              title={
                layer.locked
                  ? '解锁图层（恢复悬停、选择与拖动）'
                  : '锁定图层（禁止悬停、选择与拖动）'
              }
              onClick={() => onToggleLock(layer.name)}
              className={`${layerButton} w-7.75 ${
                layer.locked
                  ? 'border-[rgba(251,191,36,0.3)] bg-[rgba(251,191,36,0.09)] text-[#fbbf24] hover:border-[rgba(251,191,36,0.3)] hover:bg-[rgba(251,191,36,0.09)]'
                  : `${layerButtonIdle} text-[#62788f] hover:text-[#c7d9ea]`
              }`}
            >
              <LockIcon className="size-3.5 stroke-[1.5]" />
            </button>
          </li>
        ))}
      </ul>

      <p className="mx-0.5 mt-1.25 mb-0 font-mono text-[9.5px] leading-[1.3] tracking-[0.02em] text-[#617992]">
        点色块切换 ACI 色 · 点锁头隔离图层
      </p>
    </section>
  )
}
