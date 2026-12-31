import type { StylePresetId, TransformAction } from './model'
import { stylePresets } from './model'
import type { TargetOptionGroup } from './useCadDemo'
import { useDemoText } from './locale'
import { Button, Option } from './controls'
import { panel, sectionHead, sectionHeading, sectionKicker } from './styles'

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
          <p className={sectionKicker}>
            {t('几何与外观', 'TRANSFORM & STYLE')}
          </p>
          <h2 id="transform-heading" className={sectionHeading}>
            {t('变形与样式', 'Transforms and styles')}
          </h2>
        </div>
        <Button appearance="plain" variant="brand" onClick={onReset}>
          {t('重置对象', 'Reset entity')}
        </Button>
      </div>

      <wa-select
        id="transform-target"
        size="xs"
        className="workbench-inline-select mb-1.5"
        label={t('操作对象', 'Target entity')}
        value={selectedTargetId}
        onchange={(event) => {
          const value = event.currentTarget.value
          if (typeof value === 'string') onSelectTarget(value)
        }}
      >
        {targetGroups.map((group) => (
          <div key={group.layerId} role="group" aria-label={group.label}>
            <div className="workbench-option-group" aria-hidden="true">
              {group.label}
            </div>
            {group.options.map((option) => (
              <Option key={option.id} value={option.id}>
                {option.label} · {option.typeLabel}
              </Option>
            ))}
          </div>
        ))}
      </wa-select>

      <div
        role="group"
        aria-label={t('对当前对象执行变形', 'Transform the current entity')}
        className="grid grid-cols-4 gap-1.5"
      >
        {transformActions.map(({ action, label, title }) => (
          <Button
            key={action}
            data-transform={action}
            title={t(...title)}
            onClick={() => onTransform(action)}
          >
            {t(...label)}
          </Button>
        ))}
      </div>

      <div className="mt-1.75 flex items-center gap-2">
        <span className="workbench-muted flex-none text-[10.5px]">
          {t('实体样式', 'Entity style')}
        </span>
        <div
          role="group"
          aria-label={t('实体样式预设', 'Entity style presets')}
          className="grid min-w-0 flex-1 grid-cols-3 gap-1.25"
        >
          {stylePresets.map((preset) => (
            <Button
              key={preset.id}
              data-style={preset.id}
              aria-pressed={preset.id === stylePreset}
              variant={preset.id === stylePreset ? 'brand' : 'neutral'}
              appearance={
                preset.id === stylePreset ? 'filled-outlined' : 'outlined'
              }
              onClick={() => onStylePreset(preset.id)}
            >
              {t(...preset.label)}
            </Button>
          ))}
        </div>
      </div>

      <p
        aria-live="polite"
        className="workbench-emphasis mt-1.5 mb-0 min-h-3.75 overflow-hidden font-mono text-[10px] leading-[1.45] font-medium text-ellipsis whitespace-nowrap"
      >
        {transformStatus}
      </p>
    </section>
  )
}
