import type { CadDemoModel } from './useCadDemo'
import { LayerPanel } from './LayerPanel'
import { TransformPanel } from './TransformPanel'
import { OrganizationPanel } from './OrganizationPanel'
import { DataPanel } from './DataPanel'
import { Snippet } from './Snippet'

const statCell = 'min-w-0 border-l border-hairline pt-2.5 pb-2.5 pl-3.5'
const statLabel =
  'mb-1 block text-[10.5px] leading-[1.15] tracking-wider text-faint'
const statValue =
  'block font-mono text-[22px] leading-none font-semibold tracking-tighter text-[#e7f3fb] tabular-nums'

const pad2 = (value: number) => String(value).padStart(2, '0')

export function Sidebar({ demo }: { demo: CadDemoModel }) {
  const { actions } = demo
  const allHidden = demo.layers.every((layer) => !layer.visible)

  return (
    <aside
      className="min-h-0 overflow-y-auto py-1 pr-2 pl-0.5 [scrollbar-color:rgba(111,148,180,0.3)_transparent] max-[920px]:overflow-visible max-[920px]:p-0"
      style={{ scrollbarWidth: 'thin' }}
    >
      <section aria-labelledby="hero-title">
        <p className="mb-3.5 flex items-center gap-2.25 font-mono text-[10.5px] leading-none font-semibold tracking-[0.17em] text-[#70d5f8]">
          <span
            aria-hidden="true"
            className="block h-px w-5 bg-[linear-gradient(90deg,#4bdcff,transparent)]"
          />
          CAD ENTITY WORKBENCH
        </p>
        <h1
          id="hero-title"
          className="mb-3 text-[clamp(34px,2.9vw,41px)] leading-[1.13] tracking-[-0.045em] text-[#f2f7fc] font-[750]"
        >
          把 CAD 实体
          <br />
          <em className="bg-[linear-gradient(95deg,#7fe4ff_5%,#75adff_55%,#c3a4ff_100%)] bg-clip-text text-transparent not-italic">
            画进浏览器。
          </em>
        </h1>
        <p className="mb-4.5 max-w-[34em] text-[13px] leading-[1.75] text-muted compact:mb-3.5">
          CadCanvas 用 Leafer UI 绘制 CAD
          实体。每个图元独立成类，可框选、编组、复用为 CAD 块，也支持 CAD
          图层、ACI 真彩色与悬停、拖动。
        </p>
      </section>

      <dl
        aria-label="演示图纸统计"
        className="mb-4.5 grid grid-cols-3 border-y border-hairline compact:mb-3.5"
      >
        <div className="min-w-0 pt-2.5 pb-2.5">
          <dt className={statLabel}>可见图元</dt>
          <dd className={`${statValue} m-0`}>{pad2(demo.visibleCount)}</dd>
        </div>
        <div className={statCell}>
          <dt className={statLabel}>实体类型</dt>
          <dd className={`${statValue} m-0`}>06</dd>
        </div>
        <div className={statCell}>
          <dt className={statLabel}>图层</dt>
          <dd className={`${statValue} m-0`}>{pad2(demo.layerCount)}</dd>
        </div>
      </dl>

      <LayerPanel
        layers={demo.layers}
        allHidden={allHidden}
        onToggleAll={() => actions?.toggleAllLayers()}
        onToggleColor={(layerId) => actions?.toggleLayerColor(layerId)}
        onToggleLock={(layerId) => actions?.toggleLayerLock(layerId)}
        onToggleVisibility={(layerId) =>
          actions?.toggleLayerVisibility(layerId)
        }
      />

      <TransformPanel
        targetGroups={demo.targetGroups}
        selectedTargetId={demo.selectedTargetId}
        transformStatus={demo.transformStatus}
        stylePreset={demo.stylePreset}
        onSelectTarget={(targetId) => actions?.selectTarget(targetId)}
        onTransform={(action) => actions?.applyTransform(action)}
        onReset={() => actions?.resetSelected()}
        onStylePreset={(presetId) => actions?.applyStylePreset(presetId)}
      />

      <OrganizationPanel
        selection={demo.selection}
        blocks={demo.blocks}
        selectedBlockName={demo.selectedBlockName}
        onGroup={() => actions?.groupSelection()}
        onUngroup={() => actions?.ungroupSelection()}
        onExplode={() => actions?.explodeSelection()}
        onCreateBlock={() => actions?.createBlock()}
        onInsertBlock={() => actions?.insertBlock()}
        onSelectBlock={(name) => actions?.setSelectedBlock(name)}
      />

      <DataPanel
        feedback={demo.dataFeedback}
        importing={demo.importing}
        onExport={() => actions?.exportJson()}
        onImport={(file) => actions?.importJson(file)}
        onExportImage={() => actions?.exportImage()}
      />

      <Snippet />
    </aside>
  )
}
