import { useContext } from 'react'
import { openCadColorPicker } from '../cad/workbenchColorPicker'
import type { CadSerializedColor } from '../index'
import type { LayerRow } from './useCadDemo'
import { EyeIcon, LockIcon } from './icons'
import { DemoLocaleContext, useDemoText } from './locale'
import { Button } from './controls'
import { demoCommonColors } from './model'
import { sectionHead, sectionHeading, sectionKicker } from './styles'

interface LayerPanelProps {
  layers: LayerRow[]
  allHidden: boolean
  onToggleAll(): void
  onChangeColor(layerId: string, color: CadSerializedColor): void
  onToggleLock(layerId: string): void
  onToggleVisibility(layerId: string): void
}

export function LayerPanel({
  layers,
  allHidden,
  onToggleAll,
  onChangeColor,
  onToggleLock,
  onToggleVisibility,
}: LayerPanelProps) {
  const locale = useContext(DemoLocaleContext)
  const t = useDemoText()
  return (
    <section aria-labelledby="layer-heading">
      <div className={`${sectionHead} mb-2`}>
        <div>
          <p className={sectionKicker}>DEMO DRAWING</p>
          <h2 id="layer-heading" className={sectionHeading}>
            {t('图层', 'Layers')}
          </h2>
        </div>
        <Button appearance="plain" variant="brand" onClick={onToggleAll}>
          {allHidden ? t('全部显示', 'Show all') : t('全部隐藏', 'Hide all')}
        </Button>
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
            <Button
              aria-label={t(
                `更改图层 ${layer.label} 的颜色`,
                `Change color for layer ${layer.name}`,
              )}
              aria-haspopup="dialog"
              title={t(
                '更改图层颜色（ACI / RGB）',
                'Change layer color (ACI / RGB)',
              )}
              onClick={(event) =>
                openCadColorPicker({
                  anchor: event.currentTarget,
                  locale,
                  label: t(
                    `图层 ${layer.label} 的颜色`,
                    `Color for layer ${layer.name}`,
                  ),
                  value: layer.color,
                  commonColors: demoCommonColors,
                  allowInheritance: false,
                  onChange: (color) => {
                    if (color !== undefined) onChangeColor(layer.name, color)
                  },
                })
              }
              className="workbench-layer-swatch w-9 flex-none"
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
            </Button>

            <Button
              aria-pressed={layer.visible}
              aria-label={
                layer.visible
                  ? t(`隐藏图层 ${layer.label}`, `Hide layer ${layer.name}`)
                  : t(`显示图层 ${layer.label}`, `Show layer ${layer.name}`)
              }
              title={
                layer.visible
                  ? t('隐藏图层', 'Hide layer')
                  : t('显示图层', 'Show layer')
              }
              onClick={() => onToggleVisibility(layer.name)}
              data-visible={layer.visible}
              className="workbench-layer-visibility min-w-0 flex-1"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[12px] leading-[1.28] font-semibold">
                  {t(layer.label, layer.name)}
                </span>
                <span className="workbench-muted truncate font-mono text-[10px] leading-[1.35] font-medium">
                  {t(layer.meta, `${layer.entityCount} entities`)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="workbench-muted relative grid h-6 w-5.5 flex-none place-items-center"
              >
                <EyeIcon className="size-4 stroke-[1.5]" />
                {layer.visible ? null : (
                  <span className="absolute block h-[1.5px] w-4.25 rotate-[-42deg] rounded-xs bg-current" />
                )}
              </span>
            </Button>

            <Button
              aria-pressed={layer.locked}
              aria-label={
                layer.locked
                  ? t(`解锁图层 ${layer.label}`, `Unlock layer ${layer.name}`)
                  : t(`锁定图层 ${layer.label}`, `Lock layer ${layer.name}`)
              }
              title={
                layer.locked
                  ? t(
                      '解锁图层（恢复悬停、选择与拖动）',
                      'Unlock layer (enable hover, selection, and dragging)',
                    )
                  : t(
                      '锁定图层（禁止悬停、选择与拖动）',
                      'Lock layer (disable hover, selection, and dragging)',
                    )
              }
              onClick={() => onToggleLock(layer.name)}
              className="workbench-layer-lock w-7.75 flex-none"
              variant={layer.locked ? 'warning' : 'neutral'}
              appearance={layer.locked ? 'filled-outlined' : 'outlined'}
            >
              <LockIcon className="size-3.5 stroke-[1.5]" />
            </Button>
          </li>
        ))}
      </ul>

      <p className="workbench-muted mx-0.5 mt-1.25 mb-0 font-mono text-[9.5px] leading-[1.3] tracking-[0.02em]">
        {t(
          '点色块选择 ACI 或 RGB 颜色 · 点锁头锁定图层',
          'Use the swatch to choose an ACI or RGB color, or the lock to protect a layer.',
        )}
      </p>
    </section>
  )
}
