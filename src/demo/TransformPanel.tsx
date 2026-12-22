import type { StylePresetId, TransformAction } from './model'
import { stylePresets } from './model'
import type { TargetOptionGroup } from './useCadDemo'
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
  label: string
  title: string
}[] = [
  { action: 'translate', label: '平移', title: '向右平移 24 mm' },
  { action: 'rotate', label: '旋转', title: '绕对象中心逆时针旋转 15°' },
  { action: 'scale', label: '放大', title: '绕对象中心放大 12%' },
  { action: 'mirror', label: '镜像', title: '沿对象中心的水平轴镜像' },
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
            变形与样式
          </h2>
        </div>
        <button type="button" className={textButton} onClick={onReset}>
          重置对象
        </button>
      </div>

      <label
        htmlFor="transform-target"
        className="mb-1.5 flex items-center gap-2 text-[10.5px] text-[#7f95ad]"
      >
        <span className="flex-none">操作对象</span>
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
        aria-label="对当前对象执行变形"
        className="grid grid-cols-4 gap-1.5"
      >
        {transformActions.map(({ action, label, title }) => (
          <button
            key={action}
            type="button"
            data-transform={action}
            title={title}
            className={transformButton}
            onClick={() => onTransform(action)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-1.75 flex items-center gap-2">
        <span className="flex-none text-[10.5px] text-[#7f95ad]">实体样式</span>
        <div
          role="group"
          aria-label="实体样式预设"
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
