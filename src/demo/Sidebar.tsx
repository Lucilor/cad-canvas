import type { CadDemoModel } from './useCadDemo'
import { LayerPanel } from './LayerPanel'
import { TransformPanel } from './TransformPanel'
import { OrganizationPanel } from './OrganizationPanel'
import { DataPanel } from './DataPanel'
import { Snippet } from './Snippet'
import { useDemoText } from './locale'
import { Button, Option } from './controls'

export const inspectorTitles = {
  layers: ['图层', 'Layers'],
  transform: ['变形与样式', 'Transforms and styles'],
  organization: ['编组与块', 'Groups and blocks'],
  data: ['数据与图片', 'Data and images'],
  code: ['代码示例', 'Code example'],
} as const

export type InspectorPanel = keyof typeof inspectorTitles

export function Sidebar({
  demo,
  panel,
  onClose,
  onSelect,
}: {
  demo: CadDemoModel
  panel: InspectorPanel
  onClose(): void
  onSelect(panel: InspectorPanel): void
}) {
  const { actions } = demo
  const t = useDemoText()

  return (
    <aside
      className="workbench-inspector"
      aria-label={t('工具面板', 'Tools panel')}
    >
      <div className="workbench-inspector-heading">
        <wa-select
          size="xs"
          className="workbench-hidden-select-label"
          label={t('工具面板模块', 'Tools panel module')}
          value={panel}
          onchange={(event) =>
            onSelect(event.currentTarget.value as InspectorPanel)
          }
        >
          {Object.entries(inspectorTitles).map(([id, title]) => (
            <Option key={id} value={id}>
              {t(title[0], title[1])}
            </Option>
          ))}
        </wa-select>
        <Button
          appearance="plain"
          className="workbench-close"
          aria-label={t('收起工具面板', 'Close tools panel')}
          title={t('收起工具面板', 'Close tools panel')}
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </Button>
      </div>
      <div className="workbench-inspector-content">
        {panel === 'layers' ? (
          <LayerPanel
            layers={demo.layers}
            allHidden={demo.layers.every((layer) => !layer.visible)}
            onToggleAll={() => actions?.toggleAllLayers()}
            onChangeColor={(layerId, color) =>
              actions?.setLayerColor(layerId, color)
            }
            onToggleLock={(layerId) => actions?.toggleLayerLock(layerId)}
            onToggleVisibility={(layerId) =>
              actions?.toggleLayerVisibility(layerId)
            }
          />
        ) : null}
        {panel === 'transform' ? (
          <TransformPanel
            targetGroups={demo.targetGroups}
            selectedTargetId={demo.selectedTargetId}
            transformStatus={demo.transformStatus}
            stylePreset={demo.stylePreset}
            onSelectTarget={(id) => actions?.selectTarget(id)}
            onTransform={(action) => actions?.applyTransform(action)}
            onReset={() => actions?.resetSelected()}
            onStylePreset={(preset) => actions?.applyStylePreset(preset)}
          />
        ) : null}
        {panel === 'organization' ? (
          <OrganizationPanel
            selection={demo.selection}
            blocks={demo.blocks}
            selectedBlockName={demo.selectedBlockName}
            onGroup={() => actions?.groupSelection()}
            onUngroup={() => actions?.ungroupSelection()}
            onCreateBlock={() => actions?.createBlock()}
            onInsertBlock={() => actions?.insertBlock()}
            onExplode={() => actions?.explodeSelection()}
            onSelectBlock={(name) => actions?.setSelectedBlock(name)}
          />
        ) : null}
        {panel === 'data' ? (
          <DataPanel
            feedback={demo.dataFeedback}
            importing={demo.importing}
            onExport={() => actions?.exportJson()}
            onImport={(file) => actions?.importJson(file)}
            onExportImage={() => actions?.exportImage()}
          />
        ) : null}
        {panel === 'code' ? <Snippet /> : null}
      </div>
    </aside>
  )
}
