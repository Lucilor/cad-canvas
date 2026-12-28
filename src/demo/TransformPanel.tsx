import type { StylePresetId, TransformAction } from './model'
import { stylePresets } from './model'
import type { TargetOptionGroup } from './useCadDemo'
import { useDemoText } from './locale'
import {
  miniButton,
  panel,
  sectionHead,
  sectionHeading,
  sectionKicker,
  textButton,
  transformButton,
} from './styles'

interface TransformPanelProps {
  targetGroups: TargetOptionGroup[]
  selectedTargetId: string
  transformStatus: string
  stylePreset: StylePresetId
  onSelectTarget(targetId: string): void
  onTransform(action: TransformAction): void
  onReset(): void
  onStylePreset(presetId: StylePresetId): void
}

const transformActions: readonly {
  action: TransformAction
  label: readonly [string, string]
  title: readonly [string, string]
}[] = [
  {
    action: 'translate',
    label: ['平移', 'Move'],
    title: ['向右平移 24 mm', 'Move 24 mm to the right'],
  },
  {
    action: 'rotate',
    label: ['旋转', 'Rotate'],
    title: [
      '绕对象中心逆时针旋转 15°',
      'Rotate 15° counterclockwise about the center',
    ],
  },
  {
    action: 'scale',
    label: ['放大', 'Scale'],
    title: ['绕对象中心放大 12%', 'Scale up 12% about the center'],
  },
  {
    action: 'mirror',
    label: ['镜像', 'Mirror'],
    title: [
      '沿对象中心的水平轴镜像',
      'Mirror across the horizontal axis through the center',
    ],
  },
]

export function TransformPanel({
  targetGroups,
  selectedTargetId,
  transformStatus,
  stylePreset,
  onSelectTarget,
  onTransform,
  onReset,
  onStylePreset,
}: TransformPanelProps) {
  const t = useDemoText()
  return (
    <section
      aria-labelledby="transform-heading"
      className={`${panel} mt-2.5 px-3 pt-2.25 pb-2`}
    >
      <div className={`${sectionHead} mb-1.5`}>
        <div>
          <p className={`${sectionKicker} text-[#6a89a8]`}>
            TRANSFORM &amp; STYLE
          </p>
          <h2 id="transform-heading" className={sectionHeading}>
            {t('变形与样式', 'Transforms and styles')}
          </h2>
        </div>
        <button type="button" className={textButton} onClick={onReset}>
          {t('重置对象', 'Reset entity')}
        </button>
      </div>

      <label
        htmlFor="transform-target"
        className="mb-1.5 flex items-center gap-2 text-[10.5px] text-[#7f95ad]"
      >
        <span className="flex-none">{t('操作对象', 'Target entity')}</span>
        <select
          id="transform-target"
          className="h-7.5 min-w-0 flex-1 cursor-pointer rounded-lg border border-[rgba(125,176,220,0.18)] bg-[rgba(8,16,26,0.8)] px-1.75 font-mono text-[11px] font-medium text-[#d9ecfb] transition-colors duration-180 scheme-dark hover:border-[rgba(109,209,244,0.38)] hover:bg-[rgba(12,23,36,0.92)]"
          value={selectedTargetId}
          onChange={(event) => onSelectTarget(event.target.value)}
        >
          {targetGroups.map((group) => (
            <optgroup key={group.layerId} label={group.label}>
              {group.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} · {option.typeLabel}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div
        role="group"
        aria-label={t('对当前对象执行变形', 'Transform the current entity')}
        className="grid grid-cols-4 gap-1.5"
      >
        {transformActions.map(({ action, label, title }) => (
          <button
            key={action}
            type="button"
            data-transform={action}
            title={t(...title)}
            className={transformButton}
            onClick={() => onTransform(action)}
          >
            {t(...label)}
          </button>
        ))}
      </div>

      <div className="mt-1.75 flex items-center gap-2">
        <span className="flex-none text-[10.5px] text-[#7f95ad]">
          {t('实体样式', 'Entity style')}
        </span>
        <div
          role="group"
          aria-label={t('实体样式预设', 'Entity style presets')}
          className="grid min-w-0 flex-1 grid-cols-3 gap-1.25"
        >
          {stylePresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-style={preset.id}
              aria-pressed={preset.id === stylePreset}
              className={miniButton}
              onClick={() => onStylePreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <p
        aria-live="polite"
        className="mt-1.5 mb-0 min-h-3.75 overflow-hidden font-mono text-[10px] leading-[1.45] font-medium text-ellipsis whitespace-nowrap text-[#7edbf8]"
      >
        {transformStatus}
      </p>
    </section>
  )
}
