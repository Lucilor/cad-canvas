import { useEffect, useRef, useState, type RefObject } from 'react'
import { getEntityBounds } from '../cad/geometry'
import {
  demoCadLayers,
  demoDocumentProperties,
  demoLayers,
  demoStateStyles,
} from '../demo-data'
import {
  CAD_COLOR_BY_BLOCK,
  CAD_WORKBENCH_MENU_IDS,
  CadCanvas,
  parseCadDocument,
  serializeCadColor,
  type CadBoxSelectEvent,
  type CadCanvasEventHandlers,
  type CadCanvasEventName,
  type CadContextMenuData,
  type CadContextMenuRequestEvent,
  type CadEntity,
  type CadPoint,
  type CadSelectionChangeEvent,
  type CadSerializedColor,
  type CadWorkbenchLocale,
  isCadResolvedContextMenuSeparatorData,
} from '../index'
import { inspectorTitles, type InspectorPanel } from './Sidebar'
import { mountDemoDrawingPropertiesForm } from './drawingPropertiesForm'
import {
  createDemoDrawingRenderer,
  demoDrawingBackground,
} from './drawingTheme'
import { defaultDemoLocale, demoText } from './locale'
import type { WorkbenchModules } from './workbenchModules'
import {
  defaultWorkbenchTheme,
  type DemoWorkbenchTheme,
} from './workbenchTheme'
import {
  applyEntityStylePreset,
  createRegistry,
  demoCommonColors,
  demoLayerLabel,
  entityClassNames,
  entityStatus,
  FIT_PADDING,
  formatCoordinate,
  formatSigned,
  getEntityLabel,
  isDisplayedLayer,
  layerColorHex,
  layerMetaText,
  stylePresets,
  syncTargetRegistry,
  type DataFeedback,
  type DataFeedbackState,
  type StylePresetId,
  type TargetRegistry,
  type TransformAction,
  type TransformTarget,
} from './model'

export interface LayerRow {
  name: string
  label: string
  meta: string
  visible: boolean
  locked: boolean
  color: CadSerializedColor
  colorHex: string
  entityCount: number
}

export interface TargetOption {
  id: string
  label: string
  typeLabel: string
}

export interface TargetOptionGroup {
  layerId: string
  label: string
  options: TargetOption[]
}

export interface BlockOption {
  name: string
  entityCount: number
}

export interface SelectionInfo {
  selectedCount: number
  groupCount: number
  blockCount: number
  canGroup: boolean
  canUngroup: boolean
  canExplode: boolean
  canCreateBlock: boolean
}

export interface PillState {
  text: string
  visible: boolean
}

export interface ContextMenuState {
  data: CadContextMenuData
  x: number
  y: number
}

export interface CadDemoActions {
  selectTarget(id: string): void
  applyTransform(action: TransformAction): void
  resetSelected(): void
  applyStylePreset(id: StylePresetId): void
  setLayerColor(layerId: string, color: CadSerializedColor): void
  toggleLayerLock(layerId: string): void
  toggleLayerVisibility(layerId: string): void
  toggleAllLayers(): void
  groupSelection(): void
  ungroupSelection(): void
  createBlock(): void
  insertBlock(): void
  explodeSelection(): void
  setSelectedBlock(name: string): void
  exportJson(): void
  importJson(file: File): void
  exportImage(): void
  invokeContextMenuAction(id: string): void
  dismissContextMenu(): void
}

export interface CadDemoState {
  errorMessage: string | null
  layers: LayerRow[]
  visibleCount: number
  layerCount: number
  targetGroups: TargetOptionGroup[]
  selectedTargetId: string
  transformStatus: string
  stylePreset: StylePresetId
  selection: SelectionInfo
  blocks: BlockOption[]
  selectedBlockName: string
  dataFeedback: DataFeedback
  pill: PillState
  importing: boolean
  contextMenu: ContextMenuState | null
}

export interface CadDemoModel extends CadDemoState {
  hostRef: RefObject<HTMLDivElement | null>
  resetInspectorLayout(): void
  resetSettings(): void
  actions: CadDemoActions | null
}

const HIDDEN_PILL: PillState = { text: '', visible: false }

/**
 * Owns the CadCanvas instance, mirrors its state into React, and exposes the
 * imperative demo actions as a stable controller. React only renders the
 * chrome; Leafer remains the single source of truth for the drawing.
 */
export function useCadDemo(
  modules: WorkbenchModules,
  openPanel: (panel: InspectorPanel) => void,
  locale: CadWorkbenchLocale,
  onModuleVisibilityChange: (
    id: keyof WorkbenchModules,
    visible: boolean,
  ) => void,
  theme: DemoWorkbenchTheme,
  resetDemoPreferences: () => void,
): CadDemoModel {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<CadCanvas | null>(null)
  const demoEntityIds = useRef(new Set<string>())
  const registryRef = useRef<TargetRegistry>(createRegistry())
  const selectedTargetIdRef = useRef('')
  const selectedBlockRef = useRef('')
  const activeStylePresetRef = useRef<StylePresetId>('neon')
  const activeDragIdRef = useRef<string | null>(null)
  const nextBlockNumberRef = useRef(1)
  const pillTimerRef = useRef<number | null>(null)
  const pillTextRef = useRef('')
  const contextMenuRef = useRef<ContextMenuState | null>(null)

  const [actions, setActions] = useState<CadDemoActions | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [layers, setLayers] = useState<LayerRow[]>([])
  const [visibleCount, setVisibleCount] = useState(22)
  const [layerCount, setLayerCount] = useState(7)
  const [targetGroups, setTargetGroups] = useState<TargetOptionGroup[]>([])
  const [selectedTargetId, setSelectedTargetId] = useState('')
  const [transformStatus, setTransformStatus] =
    useState('CadCanvas · 未选中对象')
  const [stylePreset, setStylePreset] = useState<StylePresetId>('neon')
  const [selection, setSelection] = useState<SelectionInfo>({
    selectedCount: 0,
    groupCount: 0,
    blockCount: 0,
    canGroup: false,
    canUngroup: false,
    canExplode: false,
    canCreateBlock: false,
  })
  const [blocks, setBlocks] = useState<BlockOption[]>([])
  const [selectedBlockName, setSelectedBlockName] = useState('')
  const [dataFeedback, setFeedback] = useState<DataFeedback>({
    message: '尚未导入或导出',
    state: 'idle',
  })
  const [pill, setPill] = useState<PillState>(HIDDEN_PILL)
  const [importing, setImporting] = useState(false)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)

  const initialLocale = useRef(locale)
  const initialTheme = useRef(theme)
  const renderTypeCaptionRef = useRef<HTMLSpanElement | null>(null)
  const drawingPropertiesFormRef =
    useRef<ReturnType<typeof mountDemoDrawingPropertiesForm>>(undefined)
  const openPanelRef = useRef(openPanel)
  const onModuleVisibilityChangeRef = useRef(onModuleVisibilityChange)
  const resetDemoPreferencesRef = useRef(resetDemoPreferences)
  useEffect(() => {
    openPanelRef.current = openPanel
  }, [openPanel])
  useEffect(() => {
    onModuleVisibilityChangeRef.current = onModuleVisibilityChange
  }, [onModuleVisibilityChange])
  useEffect(() => {
    resetDemoPreferencesRef.current = resetDemoPreferences
  }, [resetDemoPreferences])

  useEffect(() => {
    const container = hostRef.current
    if (!container) return

    const registry = createRegistry()
    registryRef.current = registry
    const entities = demoLayers.flatMap((layer) => layer.entities)
    const seedIds = new Set(entities.map(({ id }) => id))
    demoEntityIds.current = seedIds

    let canvas: CadCanvas
    try {
      canvas = new CadCanvas(container, {
        persistence: { key: 'cadcanvas:demo-settings:v1' },
        entities,
        layers: demoCadLayers,
        documentProperties: demoDocumentProperties,
        background: demoDrawingBackground(defaultWorkbenchTheme.colorScheme),
        entityRenderer: createDemoDrawingRenderer(
          seedIds,
          initialTheme.current,
        ),
        selectionMode: 'multiple',
        clearSelectionOnBlankClick: false,
        stateStyles: demoStateStyles,
        ui: {
          locale: defaultDemoLocale,
          commonColors: demoCommonColors,
          theme: { colorScheme: defaultWorkbenchTheme.colorScheme },
          onModuleVisibilityChange: (module, visible) => {
            onModuleVisibilityChangeRef.current(
              module === 'menu' ? 'ribbon' : module,
              visible,
            )
          },
          menus: [
            {
              id: 'demo',
              label: ({ locale }) => demoText(locale, '工具', 'Tools'),
              items: (Object.keys(inspectorTitles) as InspectorPanel[]).map(
                (id) => ({
                  id: `demo.${id}`,
                  label: ({ locale }) =>
                    demoText(
                      locale,
                      inspectorTitles[id][0],
                      inspectorTitles[id][1],
                    ),
                  action: () => openPanelRef.current(id),
                }),
              ),
            },
          ],
          menuOverrides: {
            [CAD_WORKBENCH_MENU_IDS.fit]: {
              action: ({ canvas }) => {
                canvas.fitToView(FIT_PADDING)
              },
            },
            [CAD_WORKBENCH_MENU_IDS.resetSettings]: {
              action: ({ canvas }) => {
                canvas.resetSettings()
                resetDemoPreferencesRef.current()
              },
            },
          },
        },
      })
      canvas.fitToView(FIT_PADDING)
      syncTargetRegistry(registry, canvas.getEntities())
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error))
      return
    }
    canvasRef.current = canvas
    const doc = container.ownerDocument
    const drawingPropertiesForm = mountDemoDrawingPropertiesForm(
      doc,
      canvas,
      initialLocale.current,
    )
    drawingPropertiesFormRef.current = drawingPropertiesForm
    const renderTypeField = doc.createElement('label')
    renderTypeField.className = 'cad-inspector-field'
    const renderTypeCaption = doc.createElement('span')
    const renderTypeOutput = doc.createElement('output')
    renderTypeCaption.textContent = demoText(
      initialLocale.current,
      '渲染类型',
      'Render type',
    )
    renderTypeField.append(renderTypeCaption, renderTypeOutput)
    renderTypeCaptionRef.current = renderTypeCaption
    const removeRenderType = canvas.workbench?.addInspectorForm(
      'entity',
      renderTypeField,
    )
    function syncRenderType() {
      const ids = canvas.getSelectedIds()
      const entity = ids.length === 1 ? canvas.getEntity(ids[0]) : undefined
      renderTypeField.hidden = !entity
      const value = entity ? entityClassNames[entity.type] : ''
      if (renderTypeOutput.value !== value) renderTypeOutput.value = value
    }
    const stopRenderTypeSelection = canvas.on('selectionChange', syncRenderType)
    const stopRenderTypeEntities = canvas.on('entitiesChange', syncRenderType)
    syncRenderType()
    setErrorMessage(null)
    // Reset every mirror of the previous instance (React StrictMode remounts).
    activeStylePresetRef.current = 'neon'
    activeDragIdRef.current = null
    nextBlockNumberRef.current = 1
    setStylePreset('neon')
    setFeedback({ message: '尚未导入或导出', state: 'idle' })
    setImporting(false)
    contextMenuRef.current = null
    setContextMenu(null)

    let disposed = false

    function chooseTarget(id: string): void {
      selectedTargetIdRef.current = id
      setSelectedTargetId(id)
    }

    function labelFor(entity: CadEntity): string {
      const target = registry.targetById.get(entity.id)
      if (target) return target.label
      return getEntityLabel(entity, demoLayerLabel(entity.layer))
    }

    function showPill(text: string, persist = false): void {
      pillTextRef.current = text
      setPill({ text, visible: true })
      if (pillTimerRef.current !== null) {
        window.clearTimeout(pillTimerRef.current)
      }
      pillTimerRef.current = null
      if (!persist) {
        pillTimerRef.current = window.setTimeout(() => {
          pillTimerRef.current = null
          setPill((current) => ({ ...current, visible: false }))
        }, 1500)
      }
    }

    function hidePill(): void {
      if (pillTimerRef.current !== null) {
        window.clearTimeout(pillTimerRef.current)
      }
      pillTimerRef.current = null
      setPill((current) => ({ ...current, visible: false }))
    }

    function openContextMenu(event: CadContextMenuRequestEvent): void {
      if (
        !event.items.some(
          (item) => !isCadResolvedContextMenuSeparatorData(item),
        )
      ) {
        closeContextMenu()
        return
      }
      const next: ContextMenuState = {
        data: { context: event.context, items: event.items },
        x: event.context.originalEvent.clientX,
        y: event.context.originalEvent.clientY,
      }
      contextMenuRef.current = next
      setContextMenu(next)
    }

    function closeContextMenu(): void {
      contextMenuRef.current = null
      setContextMenu(null)
    }

    function setStatus(entity: CadEntity, detail: string): void {
      setTransformStatus(entityStatus(entity, detail))
    }

    function announceLayerAction(detail: string): void {
      showPill(detail)
      const target = registry.targetById.get(selectedTargetIdRef.current)
      if (target) setStatus(target.entity, detail)
    }

    function ensureLayerVisible(layerId: string): void {
      const layer = canvas.getLayer(layerId)
      if (layer && (!layer.visible || layer.locked)) {
        canvas.updateLayer(layerId, { visible: true, locked: false })
      }
    }

    function refreshBlockOptions(preferredName?: string): void {
      const allBlocks = canvas.getBlocks()
      const previous = preferredName ?? selectedBlockRef.current
      const items: BlockOption[] = allBlocks.map((block) => ({
        name: block.name,
        entityCount: block.entities.length,
      }))
      setBlocks(items)
      const hasBlock = (name: string) =>
        items.some((block) => block.name === name)
      const next =
        preferredName && hasBlock(preferredName)
          ? preferredName
          : hasBlock(previous)
            ? previous
            : (items[0]?.name ?? '')
      selectedBlockRef.current = next
      setSelectedBlockName(next)
    }

    function refreshOrganizationControls(): void {
      const selectedSet = new Set(canvas.getSelectedIds())
      const selected = canvas
        .getEntities()
        .filter((entity) => selectedSet.has(entity.id))
      const groupIds = new Set<string>()
      const blockInstanceIds = new Set<string>()
      for (const entity of selected) {
        if (entity.groupId !== undefined) groupIds.add(entity.groupId)
        if (entity.blockInstanceId !== undefined) {
          blockInstanceIds.add(entity.blockInstanceId)
        }
      }
      setSelection({
        selectedCount: selected.length,
        groupCount: groupIds.size,
        blockCount: blockInstanceIds.size,
        canGroup:
          selected.length >= 2 &&
          selected.every(
            (entity) =>
              entity.groupId === undefined &&
              entity.blockInstanceId === undefined,
          ),
        canUngroup: groupIds.size > 0,
        canExplode: blockInstanceIds.size > 0,
        canCreateBlock: selected.length > 0,
      })
      refreshBlockOptions()
    }

    function syncLayers(): void {
      const entities = canvas.getEntities()
      const cadLayers = canvas.getLayers()
      const counts = new Map<string, number>()
      for (const entity of entities) {
        counts.set(entity.layer, (counts.get(entity.layer) ?? 0) + 1)
      }
      const interactiveLayers = cadLayers.filter((layer) =>
        isDisplayedLayer(layer.name, counts.get(layer.name) ?? 0),
      )
      const blockInstanceCount = canvas.getBlockInstances().length
      setLayers(
        interactiveLayers.map((layer) => ({
          name: layer.name,
          label: demoLayerLabel(layer.name),
          meta: layerMetaText(
            layer.name,
            counts.get(layer.name) ?? 0,
            blockInstanceCount,
          ),
          visible: layer.visible,
          locked: layer.locked,
          color: serializeCadColor(layer.color),
          colorHex: layerColorHex(layer.color),
          entityCount: counts.get(layer.name) ?? 0,
        })),
      )
      let visibleEntities = 0
      for (const layer of interactiveLayers) {
        if (layer.visible) visibleEntities += counts.get(layer.name) ?? 0
      }
      setVisibleCount(visibleEntities)
      setLayerCount(interactiveLayers.length)
      refreshOrganizationControls()
    }

    function zoomBy(factor: number): void {
      const viewport = canvas.getViewport()
      canvas.setViewport({
        center: viewport.center,
        zoom: viewport.zoom * factor,
      })
    }

    function fitVisible(): void {
      canvas.fitToView(FIT_PADDING)
    }

    function getTransformTarget(): TransformTarget {
      const target = registry.targetById.get(selectedTargetIdRef.current)
      if (!target) throw new Error('Missing selected transform target')
      return target
    }

    function getEntityCenter(entity: CadEntity): CadPoint {
      const bounds = getEntityBounds(entity.toObject())
      return [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2]
    }

    function getSelectionCenter(ids: readonly string[]): CadPoint {
      let minX = Number.POSITIVE_INFINITY
      let minY = Number.POSITIVE_INFINITY
      let maxX = Number.NEGATIVE_INFINITY
      let maxY = Number.NEGATIVE_INFINITY
      const entities = new Map(
        canvas.getEntities().map((entity) => [entity.id, entity]),
      )
      for (const id of ids) {
        const entity = entities.get(id)
        if (!entity) continue
        const bounds = getEntityBounds(entity.toObject())
        minX = Math.min(minX, bounds.minX)
        minY = Math.min(minY, bounds.minY)
        maxX = Math.max(maxX, bounds.maxX)
        maxY = Math.max(maxY, bounds.maxY)
      }
      if (!Number.isFinite(minX)) {
        return getEntityCenter(getTransformTarget().entity)
      }
      return [(minX + maxX) / 2, (minY + maxY) / 2]
    }

    function refreshTransformOptions(preferredId?: string): void {
      const wanted = preferredId ?? selectedTargetIdRef.current
      syncTargetRegistry(registry, canvas.getEntities())
      const grouped = new Map<string, TransformTarget[]>()
      for (const target of registry.targets) {
        const group = grouped.get(target.layerId)
        if (group) group.push(target)
        else grouped.set(target.layerId, [target])
      }
      setTargetGroups(
        [...grouped].map(([layerId, targets]) => ({
          layerId,
          label: demoLayerLabel(layerId),
          options: targets.map((target) => ({
            id: target.id,
            label: target.label,
            typeLabel: entityClassNames[target.entity.type],
          })),
        })),
      )
      const nextId = registry.targetById.has(wanted)
        ? wanted
        : (registry.targets[0]?.id ?? '')
      chooseTarget(nextId)
    }

    function selectTransformTarget(target: TransformTarget): void {
      ensureLayerVisible(target.layerId)
      const selectedIds = canvas.getSelectedIds()
      if (selectedIds.length !== 1 || selectedIds[0] !== target.id) {
        canvas.setSelectedIds([target.id])
      }
      chooseTarget(target.id)
      setStatus(target.entity, '已选择 · 单击夹点编辑')
      showPill(`当前对象 · ${target.label}`)
    }

    function applyTransform(action: TransformAction): void {
      const selectedIds = canvas.getSelectedIds()
      if (selectedIds.length === 0) return
      const selectedSet = new Set(selectedIds)
      const center = getSelectionCenter(selectedIds)
      let detail = ''

      switch (action) {
        case 'translate':
          detail = 'translate(24, 0)'
          break
        case 'rotate':
          detail = 'rotate(15°, center)'
          break
        case 'scale':
          detail = 'scale(1.12, center)'
          break
        case 'mirror':
          detail = 'mirror(水平轴)'
          break
      }

      const entities = canvas.getEntities()
      for (const entity of entities) {
        if (!selectedSet.has(entity.id)) continue
        if (action === 'translate') entity.translate(24, 0)
        else if (action === 'rotate') entity.rotate(15, center)
        else if (action === 'scale') entity.scale(1.12, center)
        else entity.mirror({ point: center, angle: 0 })
      }

      canvas.render(entities)
      refreshTransformOptions()
      syncLayers()
      const primary =
        registry.targetById.get(selectedTargetIdRef.current) ??
        registry.targetById.get(selectedIds.at(-1) ?? '') ??
        getTransformTarget()
      setStatus(
        primary.entity,
        selectedIds.length > 1
          ? `${detail} · ${selectedIds.length} 个对象`
          : detail,
      )
      showPill(
        selectedIds.length > 1
          ? `变形 · ${selectedIds.length} 个对象 · ${detail}`
          : `变形 · ${primary.label} · ${detail}`,
      )
    }

    function resetSelectedEntities(
      preferredId: string | undefined,
      detail: string,
    ): void {
      const ids = canvas.getSelectedIds()
      if (ids.length === 0) return
      const entities = canvas.getEntities()
      const selectedSet = new Set(ids)
      let changed = false
      for (let index = 0; index < entities.length; index += 1) {
        const current = entities[index]
        if (!current || !selectedSet.has(current.id)) continue
        const original = registry.originalTargets.get(current.id)
        if (!original) continue
        const restored = original.clone()
        restored.groupId = current.groupId
        restored.blockInstanceId = current.blockInstanceId
        restored.blockName = current.blockName
        applyEntityStylePreset(registry, restored, activeStylePresetRef.current)
        entities[index] = restored
        changed = true
        ensureLayerVisible(restored.layer)
      }
      if (changed) canvas.render(entities)
      refreshTransformOptions(preferredId)
      syncLayers()
      const primaryId =
        preferredId && registry.targetById.has(preferredId)
          ? preferredId
          : (canvas.getSelectedIds().at(-1) ?? selectedTargetIdRef.current)
      const primary = registry.targetById.get(primaryId)
      if (primary) {
        chooseTarget(primary.id)
        setStatus(primary.entity, detail)
      }
    }

    function showOrganizationError(error: unknown): void {
      const message = error instanceof Error ? error.message : String(error)
      const primary = registry.targetById.get(selectedTargetIdRef.current)
      if (primary) setStatus(primary.entity, `操作未完成 · ${message}`)
      showPill(`操作未完成 · ${message}`)
    }

    function groupCurrentSelection(): void {
      try {
        const selectedIds = canvas.getSelectedIds()
        const groupId = canvas.group(selectedIds)
        syncLayers()
        const primary =
          registry.targetById.get(selectedTargetIdRef.current) ??
          registry.targetById.get(selectedIds[0] ?? '') ??
          getTransformTarget()
        setStatus(
          primary.entity,
          `已组合 · ${groupId} · ${selectedIds.length} 个图元`,
        )
        showPill(`已组合 · ${selectedIds.length} 个图元`)
      } catch (error) {
        showOrganizationError(error)
      }
    }

    function ungroupCurrentSelection(): void {
      try {
        const selectedSet = new Set(canvas.getSelectedIds())
        const groupIds = new Set<string>()
        for (const entity of canvas.getEntities()) {
          if (selectedSet.has(entity.id) && entity.groupId !== undefined) {
            groupIds.add(entity.groupId)
          }
        }
        let releasedCount = 0
        for (const groupId of groupIds) {
          const memberIds = canvas.ungroup(groupId)
          releasedCount += memberIds.length
        }
        syncLayers()
        const primary =
          registry.targetById.get(selectedTargetIdRef.current) ??
          registry.targetById.get(canvas.getSelectedIds()[0] ?? '') ??
          getTransformTarget()
        setStatus(primary.entity, `已取消组合 · 释放 ${releasedCount} 个图元`)
        showPill(`取消组合 · ${releasedCount} 个图元`)
      } catch (error) {
        showOrganizationError(error)
      }
    }

    function createBlockFromSelection(): void {
      try {
        const selectedIds = canvas.getSelectedIds()
        if (selectedIds.length === 0) {
          throw new RangeError('请先选择至少一个图元')
        }
        let name = ''
        do {
          name = `BLOCK-${String(nextBlockNumberRef.current).padStart(2, '0')}`
          nextBlockNumberRef.current += 1
        } while (canvas.getBlock(name))
        const definition = canvas.createBlock(
          name,
          selectedIds,
          getSelectionCenter(selectedIds),
        )
        refreshBlockOptions(name)
        refreshOrganizationControls()
        const primary =
          registry.targetById.get(selectedTargetIdRef.current) ??
          registry.targetById.get(selectedIds[0] ?? '') ??
          getTransformTarget()
        setStatus(
          primary.entity,
          `已创建块 ${definition.name} · ${definition.entities.length} 个图元`,
        )
        showPill(`创建块 · ${definition.name}`)
      } catch (error) {
        showOrganizationError(error)
      }
    }

    function insertSelectedBlock(): void {
      try {
        const blockName = selectedBlockRef.current
        if (!blockName) {
          throw new RangeError('尚无块定义，请先选择图元并创建块')
        }
        const instanceCount = canvas.getBlockInstances().length
        const insertionPoint: CadPoint = [
          1130 + Math.floor(instanceCount / 3) * 150,
          210 + (instanceCount % 3) * 230,
        ]
        const instance = canvas.insertBlock(blockName, insertionPoint, {
          layer: 'blocks',
        })
        // The demo's "blocks" layer owns inserted references. Members use
        // ByBlock, so they follow the reference's ByLayer color on that layer.
        const movedEntities = canvas.getEntities().map((entity) => {
          const copy = entity.clone()
          if (copy.blockInstanceId === instance.id) {
            copy.color = CAD_COLOR_BY_BLOCK
          }
          return copy
        })
        canvas.render(movedEntities)
        ensureLayerVisible('blocks')
        refreshTransformOptions(instance.entityIds[0])
        refreshBlockOptions(blockName)
        syncLayers()
        canvas.setSelectedIds(instance.entityIds)
        fitVisible()
        const primary =
          registry.targetById.get(instance.entityIds[0] ?? '') ??
          getTransformTarget()
        setStatus(
          primary.entity,
          `已插入块 ${blockName} · ${instance.entityIds.length} 个图元`,
        )
        showPill(`插入块 · ${blockName}`)
      } catch (error) {
        showOrganizationError(error)
      }
    }

    function explodeSelectedBlocks(): void {
      try {
        const selectedSet = new Set(canvas.getSelectedIds())
        const instances = canvas
          .getBlockInstances()
          .filter((instance) =>
            instance.entityIds.some((entityId) => selectedSet.has(entityId)),
          )
        if (instances.length === 0) {
          throw new RangeError('请先选择要分解的块实例')
        }
        const releasedIds: string[] = []
        for (const instance of instances) {
          releasedIds.push(...canvas.explodeBlock(instance.id))
        }
        ensureLayerVisible('blocks')
        refreshTransformOptions(releasedIds[0])
        syncLayers()
        const primary =
          registry.targetById.get(
            releasedIds[0] ?? selectedTargetIdRef.current,
          ) ??
          registry.targetById.get(canvas.getSelectedIds()[0] ?? '') ??
          getTransformTarget()
        chooseTarget(primary.id)
        setStatus(
          primary.entity,
          `已分解块 · 释放 ${releasedIds.length} 个图元`,
        )
        showPill(`分解块 · 释放 ${releasedIds.length} 个图元`)
      } catch (error) {
        showOrganizationError(error)
      }
    }

    function applyStylePreset(presetId: StylePresetId): void {
      const preset = stylePresets.find((item) => item.id === presetId)
      if (!preset) return
      activeStylePresetRef.current = presetId
      setStylePreset(presetId)
      const entities = canvas.getEntities()
      for (const entity of entities) {
        applyEntityStylePreset(registry, entity, presetId)
      }
      canvas.render(entities)
      refreshTransformOptions()
      syncLayers()
      const target = registry.targetById.get(selectedTargetIdRef.current)
      if (target) setStatus(target.entity, `样式 · ${preset.label}`)
      showPill(`实体样式 · ${preset.label}`)
    }

    function mirrorSelectionHorizontally(targetIds: readonly string[]): void {
      if (targetIds.length === 0) return
      const center = getSelectionCenter(targetIds)
      let changed = 0
      for (const id of targetIds) {
        const entity = canvas.getEntity(id)
        if (!entity) continue
        entity.mirror({ point: center, angle: 0 })
        canvas.updateEntity(id, entity)
        changed += 1
      }
      if (changed === 0) return
      const primary = registry.targetById.get(targetIds[0] ?? '')?.entity
      if (primary) setStatus(primary, `水平镜像 · ${changed} 个图元`)
      showPill(`水平镜像 · ${changed} 个图元`)
    }

    function bindCanvasEvents(): void {
      const handlers: CadCanvasEventHandlers = {
        hover: ({ entity }) => {
          showPill(`悬停 · ${labelFor(entity)}`, true)
        },
        hoverEnd: () => {
          if (pillTextRef.current.startsWith('悬停')) hidePill()
        },
        click: ({ entity }) => {
          showPill(`单击 · ${labelFor(entity)}`)
        },
        selectionChange: (event: CadSelectionChangeEvent) => {
          refreshOrganizationControls()
          const lastId = event.selectedIds.at(-1) ?? null
          if (lastId !== null) {
            const target = registry.targetById.get(lastId)
            if (target) {
              chooseTarget(target.id)
              if (activeDragIdRef.current === null) {
                setStatus(
                  target.entity,
                  event.selectedIds.length > 1
                    ? `多选 ${event.selectedIds.length} 个 · 当前 ${target.label}`
                    : '已选择 · 单击夹点编辑',
                )
              }
            }
            if (activeDragIdRef.current === null) {
              showPill(
                event.selectedIds.length > 1
                  ? `已选择 ${event.selectedIds.length} 个实体`
                  : `已选择 · ${target?.label ?? lastId}`,
              )
            }
          } else if (activeDragIdRef.current === null) {
            const target = registry.targetById.get(selectedTargetIdRef.current)
            if (target) setStatus(target.entity, '未选中对象')
            else setTransformStatus('CadCanvas · 未选中对象')
            showPill('选择已清空')
          }
        },
        dragStart: ({ entity, affectedIds }) => {
          activeDragIdRef.current = entity.id
          chooseTarget(entity.id)
          const movedCount = affectedIds.length
          setStatus(
            entity,
            movedCount > 1
              ? `拖动中 · 编组 ${movedCount} 个图元 · 松开以放置，Esc 取消`
              : '拖动中 · 松开以放置，Esc 取消',
          )
          showPill(
            movedCount > 1
              ? `拖动开始 · ${labelFor(entity)} 等 ${movedCount} 个图元`
              : `拖动开始 · ${labelFor(entity)}`,
            true,
          )
        },
        drag: ({ entity, delta, affectedIds }) => {
          const detail = `Δ (${formatSigned(delta[0])}, ${formatSigned(delta[1])}) mm`
          setStatus(
            entity,
            affectedIds.length > 1
              ? `拖动中 · ${affectedIds.length} 个图元 · ${detail}`
              : `拖动中 · ${detail}`,
          )
          showPill(
            affectedIds.length > 1
              ? `拖动中 · ${affectedIds.length} 个图元 · ${detail}`
              : `拖动中 · ${labelFor(entity)} · ${detail}`,
            true,
          )
        },
        dragEnd: (event) => {
          activeDragIdRef.current = null
          const { entity, delta, canceled, affectedIds } = event
          if (canceled) {
            setStatus(
              entity,
              affectedIds.length > 1
                ? `已取消拖动 · ${affectedIds.length} 个图元 · 几何未变更`
                : '已取消拖动 · 几何未变更',
            )
            showPill(
              affectedIds.length > 1
                ? `已取消拖动 · ${affectedIds.length} 个图元`
                : `已取消拖动 · ${labelFor(entity)}`,
            )
            return
          }

          refreshTransformOptions(entity.id)
          syncLayers()
          const target = registry.targetById.get(entity.id)
          const committed = target?.entity ?? entity
          const detail = `Δ (${formatSigned(delta[0])}, ${formatSigned(delta[1])}) mm`
          setStatus(
            committed,
            affectedIds.length > 1
              ? `拖动完成 · ${affectedIds.length} 个图元 · ${detail}`
              : `拖动完成 · ${detail}`,
          )
          showPill(
            affectedIds.length > 1
              ? `拖动完成 · ${affectedIds.length} 个图元 · ${detail}`
              : `拖动完成 · ${labelFor(committed)} · ${detail}`,
          )
        },
        doubleClick: ({ entity }) => {
          const target = registry.targetById.get(entity.id)
          if (!target) return
          resetSelectedEntities(entity.id, '双击复位 · 已还原初始几何')
          showPill(`双击复位 · ${target.label}`)
        },
        contextMenu: ({ entity, point }) => {
          const target = registry.targetById.get(entity.id)
          if (!target) return
          setStatus(
            target.entity,
            `右键 · (${formatCoordinate(point[0])}, ${formatCoordinate(point[1])}) mm`,
          )
          showPill(`右键菜单 · ${target.label}`)
        },
        contextMenuRequest: (event) => {
          openContextMenu(event)
        },
        entitiesChange: ({ removedIds }) => {
          for (const id of removedIds) seedIds.delete(id)
          refreshTransformOptions()
          syncLayers()
        },
        documentChange: ({ reason }) => {
          if (reason === 'import' && seedIds.size > 0) {
            seedIds.clear()
            canvas.setEntityRenderer(undefined)
          }
        },
        layersChange: syncLayers,
        boxSelect: (event: CadBoxSelectEvent) => {
          const label = event.mode === 'window' ? '窗口' : '交叉'
          const count = event.entityIds.length
          showPill(`框选完成 · ${label} · ${count} 个图元`)
          const target = registry.targetById.get(selectedTargetIdRef.current)
          if (target) {
            setStatus(
              target.entity,
              `框选 · ${label} · ${count} 个图元 · 已选 ${event.selectedIds.length} 个`,
            )
          }
        },
      }
      const subscribe = <T extends CadCanvasEventName>(
        type: T,
        listener: CadCanvasEventHandlers[T] | undefined,
      ): void => {
        if (listener) canvas.on(type, listener)
      }
      subscribe('hover', handlers.hover)
      subscribe('hoverEnd', handlers.hoverEnd)
      subscribe('click', handlers.click)
      subscribe('doubleClick', handlers.doubleClick)
      subscribe('dragStart', handlers.dragStart)
      subscribe('drag', handlers.drag)
      subscribe('dragEnd', handlers.dragEnd)
      subscribe('contextMenu', handlers.contextMenu)
      subscribe('contextMenuRequest', handlers.contextMenuRequest)
      subscribe('boxSelect', handlers.boxSelect)
      subscribe('selectionChange', handlers.selectionChange)
      subscribe('entitiesChange', handlers.entitiesChange)
      subscribe('layersChange', handlers.layersChange)
      subscribe('documentChange', handlers.documentChange)
    }

    function setDataFeedback(message: string, state: DataFeedbackState): void {
      setFeedback({ message, state })
    }

    function reportDataError(action: string, error: unknown): void {
      const message = error instanceof Error ? error.message : String(error)
      setDataFeedback(`${action} · ${message}`, 'error')
      showPill(`${action} · ${message}`)
    }

    function createDownloadName(extension: string): string {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const drawingNumber = canvas.getDocumentProperties().drawingNumber
      const baseName =
        typeof drawingNumber === 'string'
          ? drawingNumber
              .replace(/[^a-zA-Z0-9_-]+/g, '-')
              .replace(/^-+|-+$/g, '')
          : ''
      return `${baseName || 'cad-canvas'}-${stamp}.${extension}`
    }

    function downloadBlob(blob: Blob, filename: string): void {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.hidden = true
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      // Give the browser time to read the Blob after the anchor click; revoking
      // too early can cancel larger image downloads before they finish.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    }

    function exportJsonDocument(): void {
      try {
        const json = canvas.exportToJson()
        const blob = new Blob([json], {
          type: 'application/json;charset=utf-8',
        })
        const filename = createDownloadName('json')
        downloadBlob(blob, filename)
        const kilobytes = (blob.size / 1024).toFixed(1)
        setDataFeedback(
          `已导出 ${filename} · ${kilobytes} KB · 格式版本 1`,
          'success',
        )
        showPill('已导出 JSON')
      } catch (error) {
        reportDataError('导出失败', error)
      }
    }

    function exportPngImage(): void {
      try {
        const base64 = canvas.toBase64({ type: 'image/png', pixelRatio: 2 })
        const binary = window.atob(base64)
        const bytes = new Uint8Array(binary.length)
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index)
        }
        const blob = new Blob([bytes], { type: 'image/png' })
        const filename = createDownloadName('png')
        downloadBlob(blob, filename)
        const kilobytes = (blob.size / 1024).toFixed(1)
        setDataFeedback(
          `已导出 ${filename} · ${kilobytes} KB · PNG · 2×`,
          'success',
        )
        showPill('已导出 PNG 图片')
      } catch (error) {
        reportDataError('导出图片失败', error)
      }
    }

    function refreshAfterImport(): void {
      registry.originalTargets.clear()
      registry.initialStyles.clear()
      registry.styleGroupById.clear()
      activeStylePresetRef.current = 'neon'
      setStylePreset('neon')
      activeDragIdRef.current = null
      nextBlockNumberRef.current = 1
      syncTargetRegistry(registry, canvas.getEntities())
      refreshTransformOptions()
      syncLayers()
      fitVisible()
    }

    async function importJsonFile(file: File): Promise<void> {
      setImporting(true)
      try {
        const text = await file.text()
        // Validate before asking to replace the current drawing, so malformed
        // files report their error without prompting or changing anything.
        const document = parseCadDocument(text)
        if (
          !window.confirm(`导入“${file.name}”将替换当前画布内容，是否继续？`)
        ) {
          setDataFeedback(`已取消导入 ${file.name} · 当前画布保持不变`, 'idle')
          showPill('已取消导入 JSON')
          return
        }
        // The canvas builds the whole document before swapping it in, so an
        // error at this stage also never partially clears the current drawing.
        canvas.importDocument(document)
        refreshAfterImport()
        const bytes = new Blob([text]).size
        const kilobytes = (bytes / 1024).toFixed(1)
        setDataFeedback(
          `已导入 ${file.name} · ${kilobytes} KB · ${canvas.getEntities().length} 个图元`,
          'success',
        )
        const primary = registry.targetById.get(selectedTargetIdRef.current)
        if (primary) {
          setStatus(primary.entity, '已导入 JSON · 请选择或拖动对象')
        } else {
          setTransformStatus('CadCanvas · 已导入 JSON · 当前文档没有实体')
        }
        showPill(`已导入 JSON · ${file.name}`)
      } catch (error) {
        reportDataError(`导入 JSON 失败（${file.name}）`, error)
      } finally {
        if (!disposed) setImporting(false)
      }
    }

    function setLayerColor(layerName: string, color: CadSerializedColor): void {
      if (disposed) return
      const layer = canvas.getLayer(layerName)
      if (!layer || serializeCadColor(layer.color) === color) return
      canvas.updateLayer(layerName, { color })
      const detail = typeof color === 'number' ? `ACI ${color}` : color
      announceLayerAction(`图层颜色 · ${demoLayerLabel(layerName)} · ${detail}`)
    }

    function toggleLayerLock(layerId: string): void {
      const layer = canvas.getLayer(layerId)
      if (!layer) return
      const locked = !layer.locked
      canvas.updateLayer(layerId, { locked })
      announceLayerAction(
        `${locked ? '锁定图层' : '解锁图层'} · ${demoLayerLabel(layerId)}`,
      )
    }

    function toggleLayerVisibility(layerId: string): void {
      const layer = canvas.getLayer(layerId)
      if (!layer) return
      const visible = !layer.visible
      canvas.updateLayer(layerId, { visible })
      announceLayerAction(
        `${visible ? '显示图层' : '隐藏图层'} · ${demoLayerLabel(layerId)}`,
      )
    }

    function toggleAllLayers(): void {
      const counts = new Map<string, number>()
      for (const entity of canvas.getEntities()) {
        counts.set(entity.layer, (counts.get(entity.layer) ?? 0) + 1)
      }
      const states = canvas
        .getLayers()
        .filter((layer) =>
          isDisplayedLayer(layer.name, counts.get(layer.name) ?? 0),
        )
      const anyVisible = states.some((layer) => layer.visible)
      for (const layer of states) {
        if (layer.visible === anyVisible) {
          canvas.updateLayer(layer.name, { visible: !anyVisible })
        }
      }
      announceLayerAction(anyVisible ? '已隐藏全部图层' : '已显示全部图层')
    }

    function setSelectedBlock(name: string): void {
      selectedBlockRef.current = name
      setSelectedBlockName(name)
    }

    const controller: CadDemoActions = {
      selectTarget: (id) => {
        const target = registry.targetById.get(id)
        if (target) selectTransformTarget(target)
      },
      applyTransform,
      resetSelected: () => {
        if (canvas.getSelectedIds().length === 0) return
        const target = getTransformTarget()
        resetSelectedEntities(target.id, '已重置到初始几何')
        showPill(`重置对象 · ${target.label}`)
      },
      applyStylePreset,
      setLayerColor,
      toggleLayerLock,
      toggleLayerVisibility,
      toggleAllLayers,
      groupSelection: groupCurrentSelection,
      ungroupSelection: ungroupCurrentSelection,
      createBlock: createBlockFromSelection,
      insertBlock: insertSelectedBlock,
      explodeSelection: explodeSelectedBlocks,
      setSelectedBlock,
      exportJson: exportJsonDocument,
      importJson: (file) => {
        void importJsonFile(file)
      },
      exportImage: exportPngImage,
      invokeContextMenuAction: (id) => {
        const menu = contextMenuRef.current
        if (!menu) return
        closeContextMenu()
        if (menu.data.context.canvas === canvas) {
          canvas.invokeContextMenuAction(id, menu.data.context)
        }
      },
      dismissContextMenu: closeContextMenu,
    }

    refreshTransformOptions()
    const defaultTargetId =
      demoLayers.find((layer) => layer.id === 'profile')?.entities[0]?.id ??
      canvas.getEntities()[0]?.id
    if (defaultTargetId && registry.targetById.has(defaultTargetId)) {
      chooseTarget(defaultTargetId)
    }
    canvas.registerAction({
      id: 'demo-mirror-horizontal',
      label: '水平镜像',
      icon: '⇋',
      shortcut: 'Shift+H',
      contextMenu: {
        label: '水平镜像',
        visible: ({ targetIds }) => targetIds.length > 0,
      },
      action: ({ targetIds }) => mirrorSelectionHorizontally(targetIds),
    })
    bindCanvasEvents()
    syncLayers()
    setTransformStatus('CadCanvas · 未选中对象')
    setActions(controller)

    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return
      }
      const target = event.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof Element &&
          target.closest(
            '.cad-workbench-chrome, .workbench-header, .workbench-inspector',
          )) ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return
      }
      if (event.key === '+' || event.key === '=') {
        zoomBy(1.25)
        event.preventDefault()
      } else if (event.key === '-' || event.key === '_') {
        zoomBy(0.8)
        event.preventDefault()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    const drawingHost =
      container.querySelector<HTMLElement>('[data-cad-canvas]')
    const middleFit = new AbortController()
    const listen = { capture: true, signal: middleFit.signal }
    const clickSlop = 4
    let down: PointerEvent | undefined
    let previous: PointerEvent | undefined
    const distance = (a: PointerEvent, b: PointerEvent) =>
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    function resetMiddleClick() {
      down = undefined
      previous = undefined
    }
    drawingHost?.addEventListener(
      'mousedown',
      (event) => {
        // Prevent browser autoscroll; Leafer still receives pointer events for panning.
        if (event.button === 1) event.preventDefault()
      },
      listen,
    )
    drawingHost?.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button === 1 && event.pointerType === 'mouse') down = event
        else resetMiddleClick()
      },
      listen,
    )
    drawingHost?.addEventListener(
      'pointermove',
      (event) => {
        if (
          down &&
          event.pointerId === down.pointerId &&
          distance(down, event) > clickSlop
        )
          resetMiddleClick()
      },
      listen,
    )
    drawingHost?.addEventListener(
      'pointerup',
      (event) => {
        if (!down || event.pointerId !== down.pointerId || event.button !== 1)
          return
        const start = down
        down = undefined
        if (
          distance(start, event) > clickSlop ||
          event.timeStamp - start.timeStamp > 500
        ) {
          resetMiddleClick()
          return
        }
        if (
          previous &&
          event.timeStamp - previous.timeStamp <= 500 &&
          distance(previous, event) <= clickSlop
        ) {
          resetMiddleClick()
          fitVisible()
        } else previous = event
      },
      listen,
    )
    drawingHost?.addEventListener(
      'pointerleave',
      (event) => {
        if (event.target === drawingHost) resetMiddleClick()
      },
      listen,
    )
    drawingHost?.addEventListener('pointercancel', resetMiddleClick, listen)
    window.addEventListener('blur', resetMiddleClick, listen)

    return () => {
      disposed = true
      middleFit.abort()
      window.removeEventListener('keydown', onKeyDown)
      if (pillTimerRef.current !== null) {
        window.clearTimeout(pillTimerRef.current)
        pillTimerRef.current = null
      }
      stopRenderTypeSelection()
      stopRenderTypeEntities()
      removeRenderType?.()
      drawingPropertiesForm?.destroy()
      drawingPropertiesFormRef.current = undefined
      renderTypeCaptionRef.current = null
      canvasRef.current = null
      contextMenuRef.current = null
      canvas.destroy()
    }
  }, [])

  useEffect(() => {
    canvasRef.current?.workbench?.setModuleVisible('menu', modules.ribbon)
    canvasRef.current?.workbench?.setModuleVisible('toolbar', modules.toolbar)
    canvasRef.current?.workbench?.setModuleVisible(
      'inspector',
      modules.inspector,
    )
    canvasRef.current?.workbench?.setModuleVisible(
      'statusBar',
      modules.statusBar,
    )
  }, [modules.ribbon, modules.toolbar, modules.inspector, modules.statusBar])

  useEffect(() => {
    canvasRef.current?.workbench?.setLocale(locale)
    drawingPropertiesFormRef.current?.setLocale(locale)
    if (renderTypeCaptionRef.current) {
      renderTypeCaptionRef.current.textContent = demoText(
        locale,
        '渲染类型',
        'Render type',
      )
    }
  }, [locale])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.workbench?.setTheme({
      colorScheme: theme.colorScheme,
      colors: theme.accent ? { accent: theme.accent } : {},
    })
    canvas.setBackground(demoDrawingBackground(theme.colorScheme))
    if (demoEntityIds.current.size > 0) {
      canvas.setEntityRenderer(
        createDemoDrawingRenderer(demoEntityIds.current, theme),
      )
    }
  }, [theme])

  return {
    hostRef,
    resetInspectorLayout: () =>
      canvasRef.current?.workbench?.resetInspectorLayout(),
    resetSettings: () => {
      canvasRef.current?.resetSettings()
      resetDemoPreferences()
    },
    actions,
    errorMessage,
    layers,
    visibleCount,
    layerCount,
    targetGroups,
    selectedTargetId,
    transformStatus,
    stylePreset,
    selection,
    blocks,
    selectedBlockName,
    dataFeedback,
    pill,
    importing,
    contextMenu,
  }
}
