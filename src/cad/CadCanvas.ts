import { Group, Leafer, Line, Path, UI, type IUI } from 'leafer-ui'
import '@leafer-in/export'
import '@leafer-in/scale-fixed'
import '@leafer-in/viewport'

import { getSceneBounds, type CadBounds } from './geometry'
import {
  applyEntityGeometry,
  computeEntityGrips,
  editEntityGrip,
  translateEntityData,
} from './grips'
import { createCadEntities } from './entities/factory'
import type { CadEntity } from './entities/CadEntity'
import { CadDimension } from './entities/CadDimension'
import {
  CAD_STANDARD_DIMENSION_STYLE_ID,
  normalizeCadDimensionStyle,
  normalizeCadDimensionStyles,
  resolveCadDimensionStyle,
} from './dimensionStyles'
import { CadPolyline } from './entities/CadPolyline'
import { CadSpline } from './entities/CadSpline'
import { hitTestEntity } from './hit-test'
import { findObjectSnaps, type CadObjectSnap } from './objectSnap'
import { nearestTangentTarget } from './workbenchTangentPick'
import {
  CadContextMenuRegistry,
  invokeCadContextMenuAction,
  isCadResolvedContextMenuSeparatorData,
  isReservedCadContextMenuId,
  resolveCadContextMenuData,
  type CadContextMenuButton,
  type CadContextMenuContext,
  type CadContextMenuData,
  type CadContextMenuItem,
  type CadRegisterContextMenuButtonOptions,
} from './contextMenu'
import {
  CadActionRegistry,
  type CadActionConfig,
  type CadShortcutActionContext,
} from './actions'
import {
  CAD_BUILT_IN_ACTION_IDS,
  createCadBuiltInActions,
  isCadBuiltInActionId,
} from './defaultActions'
import { CadLayer } from './CadLayer'
import {
  normalizeCadDocument,
  parseCadDocument,
  resetCadDocumentIds,
  serializeCadDocument,
} from './document'
import { createCadUuid, readCadCloneOptions, readCadId } from './ids'
import { CadDocumentError } from './errors'
import { CadEventEmitter } from './events'
import {
  CAD_HISTORY_LIMIT,
  equalCadHistoryData,
  shareCadHistoryRecords,
  type CadHistoryEntry,
  type CadHistorySnapshot,
} from './history'
import {
  createCadSettingsPersistence,
  readLineWeightSettings,
  restoreWorkbenchOptions,
  type CadCanvasSettings,
} from './canvasSettings'
import {
  cadWorkbenchModules,
  mountCadWorkbench,
  type CadWorkbench,
  type CadWorkbenchModule,
  type CadWorkbenchOptions,
} from './workbench'
import {
  cloneInteractionConfig,
  isEntityInteractionEnabled,
  readInteractionObject,
  resolveEntityInteraction,
  resolveTargetInteraction,
  type ResolvedCadInteraction,
} from './interactionConfig'
import { cloneCadProperties } from './json'
import {
  CAD_COLOR_BY_BLOCK,
  CAD_COLOR_BY_LAYER,
  CAD_DEFAULT_ACI_COLOR,
  adjustCssColorForBackground,
  parseCssColor,
  parseCadColor,
  resolveCadColor,
  rgbToHex,
  type CadColorInput,
} from './color'
import type { CadColor, CadRgbColor } from './color'
import {
  cloneBlockDefinition,
  createBlockDefinition,
  createBlockInstanceEntities,
  explodeBlockEntities,
  normalizeBlockDefinition,
  resetCadBlockDefinitionIds,
} from './blocks'
import {
  isFillVisible,
  resolveCadStyle,
  selectionDelta,
  type CadResolvedStyle,
} from './interaction'
import {
  expandSelectionUnitIds,
  matchEntitiesInBox,
  selectionAfterBoxSelectUnits,
  selectionAfterClickUnits,
} from './selection'
import { parseCadLineType, parseCadLineWeight } from './lineStyle'
import type {
  CadAutoInvertColor,
  CadBlockDefinition,
  CadBlockInsertOptions,
  CadBlockInstance,
  CadBoxSelectMode,
  CadCanvasEventHandler,
  CadCanvasEventHandlers,
  CadCanvasEventFor,
  CadCanvasEventName,
  CadCanvasOptions,
  CadCloneOptions,
  CadDimensionStyleChangeEvent,
  CadDimensionStyleData,
  CadDocument,
  CadDocumentProperties,
  CadDraftingOptions,
  CadEntitiesChangeEvent,
  CadEntityData,
  CadEntityGrip,
  CadEntityRenderer,
  CadEntityRenderResult,
  CadEntityInteractionEvent,
  CadEntityInput,
  CadGroupInput,
  CadGroupOptions,
  CadGripKind,
  CadHistoryChangeAction,
  CadImportOptions,
  CadImageEncodeOptions,
  CadImageExportOptions,
  CadImageType,
  CadInteractionEventType,
  CadInteractionConfig,
  CadInteractionOptions,
  CadLayerData,
  CadLayerUpdate,
  CadLineCap,
  CadLineWeightSettings,
  CadPoint,
  CadScreenPoint,
  CadSelectionChangeEvent,
  CadSelectionMode,
  CadStateStyles,
  CadStyle,
  CadViewport,
  CadViewportChangeReason,
} from './types'
import {
  validateAutoInvertColor,
  validateDefaultStyle,
  validateEntity,
  validateInteractionOptions,
  validateSelectionMode,
  validateStateStyles,
} from './validators'
import {
  MAX_CAD_ZOOM,
  MIN_CAD_ZOOM,
  fitBoundsToViewport,
  normalizeCadZoom,
} from './viewport'

interface ResolvedPointer {
  screenPoint: CadScreenPoint
  point: CadPoint
}

interface CadClipboardSnapshot {
  anchor: CadPoint
  entities: CadEntityData[]
  instances: CadBlockInstance[]
}

const CAD_IMAGE_TYPES: readonly CadImageType[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
]

interface ValidatedImageExportOptions {
  pixelRatio: number
  background?: string | null
}

interface ValidatedImageEncodeOptions extends ValidatedImageExportOptions {
  type: CadImageType
  quality?: number
}

interface EntityGrip {
  point: CadPoint
  kind: CadGripKind
  entity: CadEntity
  index?: number
}

const GRIP_RADIUS = 6 // Screen pixels, including a small margin around the marker.
const SNAP_RADIUS = 10

interface EntityDragGesture {
  kind: 'entity'
  pointerId: number
  entityId: string
  /** Every member moved by the drag, including group/block peers. */
  affectedIds: string[]
  grip: CadEntityGrip
  shiftKey: boolean
  snap: CadObjectSnap | undefined
  /** Resolved interaction policy at the grip. */
  interaction: ResolvedCadInteraction
  startScreen: CadScreenPoint
  startPoint: CadPoint
  /** Live pointer info for cancellation events that lack useful coordinates. */
  lastPointer: ResolvedPointer
  lastEvent: PointerEvent
  dragging: boolean
  /** Mouse grips are picked and placed with two separate clicks. */
  clickToPlace: boolean
  placing: boolean
  captured: boolean
  appliedDelta: CadPoint
  /** Original geometry snapshot of every affected entity, keyed by id. */
  originalData: Map<string, CadEntityData>
}

interface MarqueeGesture {
  kind: 'marquee'
  pointerId: number
  /** Canvas threshold captured when the gesture began. */
  dragThreshold: number
  startScreen: CadScreenPoint
  startPoint: CadPoint
  lastPointer: ResolvedPointer
  lastEvent: PointerEvent
  captured: boolean
  active: boolean
}

type PointerGesture = EntityDragGesture | MarqueeGesture

interface CadRenderEntry {
  node: UI
  interaction?: CadInteractionConfig
}

interface CadCustomHitTarget {
  entityId: string
  node: UI
  interaction: CadInteractionConfig
}

interface CadEntityHitTarget {
  entity: CadEntity
  interaction: ResolvedCadInteraction
}

interface EntityEventDetail {
  startPoint?: CadPoint
  delta?: CadPoint
  affectedIds?: string[]
  canceled?: boolean
  grip?: CadEntityGrip
}

function sameRgbColor(
  first: CadRgbColor | undefined,
  second: CadRgbColor | undefined,
): boolean {
  return (
    first === second ||
    (first !== undefined &&
      second !== undefined &&
      first.r === second.r &&
      first.g === second.g &&
      first.b === second.b)
  )
}

function sameAutoInvertColor(
  first: CadAutoInvertColor,
  second: CadAutoInvertColor,
): boolean {
  if (typeof first === 'boolean' || typeof second === 'boolean') {
    return first === second
  }
  return (
    first.referenceColor === second.referenceColor &&
    first.threshold === second.threshold
  )
}

const EVENT_NAMES: readonly CadCanvasEventName[] = [
  'hover',
  'hoverEnd',
  'click',
  'doubleClick',
  'dragStart',
  'drag',
  'dragEnd',
  'contextMenu',
  'boxSelect',
  'selectionChange',
  'selectionModeChange',
  'entitiesChange',
  'viewportChange',
  'documentChange',
  'historyChange',
  'dimensionStyleChange',
  'layersChange',
  'blocksChange',
  'clipboardChange',
  'styleChange',
  'interactionChange',
  'draftingChange',
  'actionsChange',
  'contextMenuButtonsChange',
  'destroy',
]

function isCadEventName(value: unknown): value is CadCanvasEventName {
  return (
    typeof value === 'string' &&
    (EVENT_NAMES as readonly string[]).includes(value)
  )
}

function snapshotContextMenuButtons(
  items: readonly CadContextMenuItem[],
): CadContextMenuButton[] {
  const snapshot: CadContextMenuButton[] = []
  for (const item of items) {
    if ('type' in item) continue
    const button: CadContextMenuButton = { ...item }
    if (item.children !== undefined) {
      button.children = snapshotContextMenuButtons(item.children)
    }
    snapshot.push(button)
  }
  return snapshot
}

function validateEventHandlers(value: unknown): CadCanvasEventHandlers {
  if (value === undefined) return {}
  if (!isRecord(value)) {
    throw new TypeError('CadCanvas on must be an object')
  }
  for (const [name, handler] of Object.entries(value)) {
    if (!isCadEventName(name)) {
      throw new TypeError(`Unknown CadCanvas event "${name}"`)
    }
    if (handler !== undefined && typeof handler !== 'function') {
      throw new TypeError(
        `CadCanvas event handler "${name}" must be a function`,
      )
    }
  }
  return value as CadCanvasEventHandlers
}

function validateEntityRenderer(value: unknown): CadEntityRenderer | undefined {
  if (value !== undefined && typeof value !== 'function') {
    throw new TypeError('CadCanvas entityRenderer must be a function')
  }
  return value as CadEntityRenderer | undefined
}

function validateImageExportOptions(
  value: unknown,
  label: string,
): ValidatedImageExportOptions {
  if (value === undefined) return { pixelRatio: 1 }
  if (!isRecord(value)) {
    throw new TypeError(`${label} options must be an object`)
  }
  const pixelRatio = value.pixelRatio === undefined ? 1 : value.pixelRatio
  if (
    typeof pixelRatio !== 'number' ||
    !Number.isFinite(pixelRatio) ||
    pixelRatio <= 0
  ) {
    throw new TypeError(`${label} pixelRatio must be a finite number above 0`)
  }
  const background = value.background
  if (background === undefined) return { pixelRatio }
  if (background === null) return { pixelRatio, background: null }
  if (
    typeof background !== 'string' ||
    background.trim() === '' ||
    parseCssColor(background) === undefined
  ) {
    throw new TypeError(
      `${label} background must be an opaque CSS color or null`,
    )
  }
  return { pixelRatio, background: background.trim() }
}

function validateImageEncodeOptions(
  value: unknown,
  label: string,
): ValidatedImageEncodeOptions {
  const options = validateImageExportOptions(value, label)
  if (!isRecord(value)) return { ...options, type: 'image/png' }
  const type = value.type === undefined ? 'image/png' : value.type
  if (!CAD_IMAGE_TYPES.includes(type as CadImageType)) {
    throw new TypeError(
      `${label} type must be "image/png", "image/jpeg", or "image/webp"`,
    )
  }
  const quality = value.quality
  if (
    quality !== undefined &&
    (typeof quality !== 'number' ||
      !Number.isFinite(quality) ||
      quality < 0 ||
      quality > 1)
  ) {
    throw new TypeError(`${label} quality must be a finite number from 0 to 1`)
  }
  return {
    ...options,
    type: type as CadImageType,
    ...(quality === undefined ? {} : { quality }),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string`)
  }
  return value.trim()
}

function readCadPointTuple(value: unknown, label: string): CadPoint {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new TypeError(`${label} must be a finite [x, y] tuple`)
  }
  const [x, y] = value as unknown[]
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    throw new TypeError(`${label} must be a finite [x, y] tuple`)
  }
  return [x, y]
}

interface InitialOrganization {
  entities: CadEntity[]
  blocks: Map<string, CadBlockDefinition>
  blockInstances: Map<string, CadBlockInstance>
  nextGroupNumber: number
  nextBlockInstanceNumber: number
}

function prepareInitialLayers(value: unknown): Map<string, CadLayer> {
  const layers = new Map<string, CadLayer>()
  const ids = new Set<string>()
  if (value !== undefined) {
    if (!Array.isArray(value)) {
      throw new TypeError('CadCanvas layers must be an array')
    }
    for (const input of value) {
      const generatesId =
        !(input instanceof CadLayer) &&
        isRecord(input) &&
        input.id === undefined
      const layer =
        input instanceof CadLayer
          ? input.clone()
          : new CadLayer(input as CadLayerData)
      if (layers.has(layer.name)) {
        throw new RangeError(`CAD layer "${layer.name}" already exists`)
      }
      if (generatesId && ids.has(layer.id)) layer._resetIds(ids)
      if (ids.has(layer.id)) {
        throw new RangeError(`CAD layer id "${layer.id}" already exists`)
      }
      ids.add(layer.id)
      layers.set(layer.name, layer)
    }
  }
  if (!layers.has('0')) {
    layers.set('0', new CadLayer({ name: '0', color: CAD_DEFAULT_ACI_COLOR }))
  }
  return layers
}

function assertKnownLayers(
  entities: readonly CadEntity[],
  layers: Map<string, CadLayer>,
): void {
  for (const entity of entities) {
    if (!layers.has(entity.layer)) {
      throw new RangeError(
        `Entity "${entity.id}" references unknown CAD layer "${entity.layer}"`,
      )
    }
  }
}

function prepareInitialOrganization(
  entities: CadEntity[],
  options: CadCanvasOptions,
  layers: Map<string, CadLayer>,
  dimensionStyles: ReadonlyMap<string, CadDimensionStyleData>,
): InitialOrganization {
  const blocks = new Map<string, CadBlockDefinition>()
  const blockInstances = new Map<string, CadBlockInstance>()
  const next: InitialOrganization = {
    entities,
    blocks,
    blockInstances,
    nextGroupNumber: 1,
    nextBlockInstanceNumber: 1,
  }

  if (options.blocks !== undefined) {
    if (!Array.isArray(options.blocks)) {
      throw new TypeError(
        'CadCanvas blocks must be an array of block definitions',
      )
    }
    for (const input of options.blocks) {
      const block = normalizeBlockDefinition(input)
      if (blocks.has(block.name)) {
        throw new RangeError(`Block "${block.name}" already exists`)
      }
      blocks.set(block.name, block)
    }
  }

  if (options.groups !== undefined) {
    if (!Array.isArray(options.groups)) {
      throw new TypeError('CadCanvas groups must be an array')
    }
    const usedGroupIds = new Set<string>()
    for (const entity of entities) {
      if (entity.groupId !== undefined) usedGroupIds.add(entity.groupId)
    }
    for (const rawGroup of options.groups) {
      if (!isRecord(rawGroup)) {
        throw new TypeError('CadCanvas group entries must be objects')
      }
      if (!Array.isArray(rawGroup.entityIds) || rawGroup.entityIds.length < 2) {
        throw new TypeError('A CadCanvas group requires at least two entityIds')
      }
      const memberIds = new Set<string>()
      for (const id of rawGroup.entityIds) {
        const entityId = readNonEmptyString(id, 'Group entity id')
        const entity = entities.find((candidate) => candidate.id === entityId)
        if (entity === undefined) {
          throw new RangeError(`Unknown CAD entity id "${entityId}"`)
        }
        if (entity.groupId !== undefined) {
          throw new RangeError(
            `Entity "${entityId}" already belongs to group "${entity.groupId}"`,
          )
        }
        if (entity.blockInstanceId !== undefined) {
          throw new RangeError(
            `Entity "${entityId}" belongs to block instance "${entity.blockInstanceId}" and cannot be grouped`,
          )
        }
        memberIds.add(entityId)
      }
      if (memberIds.size < 2) {
        throw new RangeError('A group requires at least two distinct entities')
      }
      let id: string
      if (rawGroup.id !== undefined) {
        id = readNonEmptyString(rawGroup.id, 'Group id')
        if (usedGroupIds.has(id)) {
          throw new RangeError(`Group id "${id}" already exists`)
        }
      } else {
        do {
          id = `group-${next.nextGroupNumber}`
          next.nextGroupNumber += 1
        } while (usedGroupIds.has(id))
      }
      usedGroupIds.add(id)
      for (const entity of entities) {
        if (memberIds.has(entity.id)) entity.groupId = id
      }
    }
  }

  if (options.blockInstances !== undefined) {
    if (!Array.isArray(options.blockInstances)) {
      throw new TypeError('CadCanvas blockInstances must be an array')
    }
    const usedInstanceIds = new Set<string>()
    for (const entity of entities) {
      if (entity.blockInstanceId !== undefined) {
        usedInstanceIds.add(entity.blockInstanceId)
      }
    }
    for (const rawInstance of options.blockInstances) {
      if (!isRecord(rawInstance)) {
        throw new TypeError('CadCanvas block instance entries must be objects')
      }
      const blockName = readNonEmptyString(
        rawInstance.blockName,
        'Block instance blockName',
      )
      const definition = blocks.get(blockName)
      if (definition === undefined) {
        throw new RangeError(`Unknown block definition "${blockName}"`)
      }
      let instanceId: string
      if (rawInstance.instanceId !== undefined) {
        instanceId = readNonEmptyString(
          rawInstance.instanceId,
          'Block instance id',
        )
        if (usedInstanceIds.has(instanceId)) {
          throw new RangeError(`Block instance "${instanceId}" already exists`)
        }
      } else {
        do {
          instanceId = `block-${next.nextBlockInstanceNumber}`
          next.nextBlockInstanceNumber += 1
        } while (usedInstanceIds.has(instanceId))
      }
      usedInstanceIds.add(instanceId)
      const insertOptions: CadBlockInsertOptions = {}
      if (rawInstance.rotation !== undefined) {
        insertOptions.rotation = rawInstance.rotation as number
      }
      if (rawInstance.scale !== undefined) {
        insertOptions.scale = rawInstance.scale as number
      }
      if (rawInstance.color !== undefined) {
        insertOptions.color = rawInstance.color as CadColor
      }
      let instanceLayer = '0'
      if (rawInstance.layer !== undefined) {
        instanceLayer = readNonEmptyString(
          rawInstance.layer,
          'Block instance layer',
        )
        insertOptions.layer = instanceLayer
      }
      if (!layers.has(instanceLayer)) {
        throw new RangeError(
          `Block instance "${instanceId}" references unknown CAD layer "${instanceLayer}"`,
        )
      }
      const instanceColor =
        rawInstance.color === undefined
          ? CAD_COLOR_BY_LAYER
          : parseCadColor(rawInstance.color, 'Block instance color')
      const created = createBlockInstanceEntities(
        definition,
        instanceId,
        rawInstance.point as CadPoint,
        insertOptions,
        dimensionStyles,
      )
      entities.push(...created)
      blockInstances.set(instanceId, {
        id: instanceId,
        blockName: definition.name,
        entityIds: created.map((entity) => entity.id),
        layer: instanceLayer,
        color: instanceColor,
        ...readBlockLineProperties(rawInstance),
      })
    }
  }

  assertKnownLayers(entities, layers)
  next.entities = createCadEntities(entities.map((entity) => entity.toObject()))
  return next
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target !== null &&
    ((typeof HTMLInputElement !== 'undefined' &&
      target instanceof HTMLInputElement) ||
      (typeof HTMLTextAreaElement !== 'undefined' &&
        target instanceof HTMLTextAreaElement) ||
      (typeof HTMLSelectElement !== 'undefined' &&
        target instanceof HTMLSelectElement) ||
      (typeof HTMLElement !== 'undefined' &&
        target instanceof HTMLElement &&
        target.isContentEditable))
  )
}

function cloneStateStyles(styles: CadStateStyles): CadStateStyles {
  const copy: CadStateStyles = {}
  if (styles.hover !== undefined) copy.hover = { ...styles.hover }
  if (styles.selected !== undefined) copy.selected = { ...styles.selected }
  if (styles.dragging !== undefined) copy.dragging = { ...styles.dragging }
  return copy
}

const lineDashes = { Dashed: [8, 4], Dotted: [1, 4], DashDot: [8, 4, 1, 4] }

function resolveLineProperty<T extends string | number>(
  value: T | 'ByLayer' | 'ByBlock' | undefined,
  layer: T | 'ByLayer' | 'ByBlock' | undefined,
  block: T | undefined,
  fallback: T,
): T {
  const resolved = value === undefined || value === 'ByLayer' ? layer : value
  if (resolved === 'ByBlock') return block ?? fallback
  return resolved === undefined || resolved === 'ByLayer' ? fallback : resolved
}

function readBlockLineProperties(input: {
  lineType?: unknown
  lineWeight?: unknown
}) {
  return {
    ...(input.lineType === undefined
      ? {}
      : { lineType: parseCadLineType(input.lineType) }),
    ...(input.lineWeight === undefined
      ? {}
      : { lineWeight: parseCadLineWeight(input.lineWeight) }),
  }
}

function cloneBlockInstance(
  instance: Omit<CadBlockInstance, 'color'> & { color: CadColorInput },
): CadBlockInstance {
  return {
    id: instance.id,
    blockName: instance.blockName,
    entityIds: [...instance.entityIds],
    layer: instance.layer,
    color: parseCadColor(instance.color, 'Block instance color'),
    ...readBlockLineProperties(instance),
  }
}

/** Adds a document path to data that became invalid after it entered the canvas. */
function exportSerializationError(
  error: unknown,
  outerPath: string,
  customProperties = false,
): never {
  if (error instanceof CadDocumentError) throw error
  const message = error instanceof Error ? error.message : String(error)
  let path = outerPath
  if (customProperties) {
    const marker = ' at '
    const start = message.indexOf(marker)
    const end = message.lastIndexOf(': ')
    const inner =
      start >= 0 && end > start ? message.slice(start + marker.length, end) : ''
    if (inner.startsWith('$')) path = `${outerPath}.properties${inner.slice(1)}`
  }
  throw new CadDocumentError(
    `Invalid CAD document at ${path}: ${message}`,
    path,
    'INVALID_DOCUMENT',
    error,
  )
}

function strokeCapFor(lineCap: CadLineCap): 'none' | 'round' | 'square' {
  return lineCap === 'butt' ? 'none' : lineCap
}

function readViewportCenter(value: unknown, label: string): CadPoint {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    typeof value[0] !== 'number' ||
    typeof value[1] !== 'number' ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  ) {
    throw new TypeError(`${label} center must be a finite [x, y] tuple`)
  }
  return [value[0], value[1]]
}

function parsePartialViewport(
  value: unknown,
): Partial<CadViewport> | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) {
    throw new TypeError('CadCanvas viewport must be an object')
  }

  const viewport: Partial<CadViewport> = {}
  if (value.center !== undefined) {
    viewport.center = readViewportCenter(value.center, 'CadCanvas viewport')
  }
  if (value.zoom !== undefined) {
    if (typeof value.zoom !== 'number' || !Number.isFinite(value.zoom)) {
      throw new TypeError('CadCanvas viewport zoom must be a finite number')
    }
    viewport.zoom = normalizeCadZoom(value.zoom)
  }
  return viewport
}

function measureHost(host: HTMLElement): { width: number; height: number } {
  return {
    width: Math.max(1, host.clientWidth),
    height: Math.max(1, host.clientHeight),
  }
}

function requireDimensionStyle(
  styles: ReadonlyMap<string, CadDimensionStyleData>,
  id: string,
): CadDimensionStyleData {
  const style = styles.get(id)
  if (style === undefined) {
    throw new RangeError(`Unknown CAD dimension style "${id}"`)
  }
  return style
}

function bindDimensionStyles(
  entities: readonly CadEntity[],
  styles: ReadonlyMap<string, CadDimensionStyleData>,
): void {
  for (const entity of entities) {
    if (
      entity instanceof CadDimension &&
      entity.dimensionStyleId !== undefined
    ) {
      entity._setDimensionStyle(
        requireDimensionStyle(styles, entity.dimensionStyleId),
      )
    }
  }
}

function validateDimensionStyles(
  entities: readonly CadEntityData[],
  styles: ReadonlyMap<string, CadDimensionStyleData>,
): void {
  for (const entity of entities) {
    if (entity.type === 'dimension' && entity.dimensionStyleId !== undefined) {
      resolveCadDimensionStyle(
        entity,
        requireDimensionStyle(styles, entity.dimensionStyleId),
      )
    }
  }
}

function geometryData(entity: CadEntity): CadEntityData {
  return entity instanceof CadDimension
    ? entity.getResolvedData()
    : entity.toObject()
}

interface CadEntityView {
  hittable: boolean
  set(data: Record<string, unknown>): void
  updateLayout(): void
  getBounds(
    type: 'box',
    relative?: unknown,
  ): { x: number; y: number; width: number; height: number }
}

/**
 * Renders CAD entities on a Leafer canvas with CAD (Y-up) coordinates.
 *
 * Each instance creates and owns a host element inside the supplied container.
 * Call `destroy()` when the canvas is no longer needed.
 */
export class CadCanvas {
  private readonly host: HTMLDivElement
  private readonly root: HTMLDivElement
  private readonly workbenchMount?: ReturnType<typeof mountCadWorkbench>
  private readonly persistence: ReturnType<typeof createCadSettingsPersistence>
  private readonly settingsDefaults: Required<
    Omit<
      CadCanvasSettings,
      | 'version'
      | 'inspectorLayout'
      | 'inspectorTab'
      | 'inspectorSectionStates'
      | 'moduleVisibility'
    >
  > & { moduleVisibility: Record<CadWorkbenchModule, boolean> }
  private readonly leafer: Leafer
  private readonly viewportLayer: Group
  private readonly worldLayer: Group
  private readonly overlayLayer: Group
  /** Native Leafer views used for rendering, bounds and picking. */
  private readonly entityViews = new Map<string, CadEntityView>()
  /** IDs whose built-in view was replaced or extended by the custom renderer. */
  private readonly customEntityIds = new Set<string>()
  /** Opt-in hit targets contributed by custom-rendered parts, in draw order. */
  private readonly customHitTargets: CadCustomHitTarget[] = []
  private readonly resizeObserver: ResizeObserver
  private readonly abortController = new AbortController()
  private readonly eventEmitter = new CadEventEmitter()
  private readonly undoHistory: CadHistoryEntry[] = []
  private readonly redoHistory: CadHistoryEntry[] = []
  private recordingHistory = false
  private restoringHistory = false
  private interaction: Required<CadInteractionOptions>
  private selectionMode: CadSelectionMode = 'single'
  private readonly clearSelectionOnBlankClick: boolean
  private readonly eventHandlers: CadCanvasEventHandlers
  private _id: string
  private _documentProperties: CadDocumentProperties
  private dimensionStyles: Map<string, CadDimensionStyleData>
  private activeDimensionStyleId: string
  private blockDefinitions: Map<string, CadBlockDefinition>
  private layers: Map<string, CadLayer>
  private blockReferences: Map<string, CadBlockInstance>

  private entities: CadEntity[] = []
  private defaultStyle: Partial<CadStyle>
  private lineWeightSettings: CadLineWeightSettings
  private stateStyles: CadStateStyles
  private entityRenderer: CadEntityRenderer | undefined
  private autoInvertColor: CadAutoInvertColor
  private autoInvertReferenceRgb: CadRgbColor | undefined
  private autoInvertThreshold: number
  private backgroundRgb: CadRgbColor | undefined
  private viewportWidth: number
  private viewportHeight: number
  private lastViewport: CadViewport = { center: [0, 0], zoom: 1 }
  private destroyed = false
  private exporting = false
  private nextGroupNumber = 1
  private nextBlockInstanceNumber = 1

  private hoveredId: string | null = null
  private hoveredIds = new Set<string>()
  /** Interaction policy under the pointer, independent of hover highlighting. */
  private pointerInteraction: ResolvedCadInteraction | undefined = undefined
  private pointerEntityId: string | null = null
  private selection = new Set<string>()
  private readonly contextMenuRegistry = new CadContextMenuRegistry()
  private readonly actionRegistry = new CadActionRegistry()
  private clipboard: CadClipboardSnapshot | null = null
  private objectSnapEnabled = false
  private orthoEnabled = false
  private gesture: PointerGesture | null = null
  private middleClickDown?: PointerEvent
  private previousMiddleClick?: PointerEvent
  private draggingIds = new Set<string>()
  private commandSelection = false
  private resettingIds = false
  private marqueePreview: { bounds: CadBounds; mode: CadBoxSelectMode } | null =
    null
  private ignoreClick = false
  private suppressGripDoubleClick = false
  private lastPointerScreen: CadScreenPoint | null = null

  constructor(container: HTMLElement, options: CadCanvasOptions = {}) {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError('CadCanvas requires an HTMLElement container')
    }
    if (!isRecord(options)) {
      throw new TypeError('CadCanvas options must be an object')
    }
    const ui = options.ui
    if (ui !== undefined && typeof ui !== 'boolean' && !isRecord(ui)) {
      throw new TypeError('CadCanvas ui must be a boolean or an object')
    }
    if (
      options.background !== undefined &&
      (typeof options.background !== 'string' ||
        options.background.trim() === '')
    ) {
      throw new TypeError('CadCanvas background must be a non-empty string')
    }
    const id =
      options.id === undefined
        ? createCadUuid()
        : readCadId(options.id, 'CadCanvas id')
    this.persistence = createCadSettingsPersistence(
      container,
      options.id === undefined ? undefined : id,
      options.persistence,
    )
    const saved = this.persistence?.initial
    const documentProperties = cloneCadProperties(
      options.documentProperties ?? {},
      'document properties',
    )
    const baseEntities = createCadEntities(options.entities ?? [])
    const defaultStyle = validateDefaultStyle(options.defaultStyle)
    const lineWeightSettings = readLineWeightSettings(
      options.lineWeightSettings === undefined
        ? {}
        : options.lineWeightSettings,
    )
    const stateStyles = validateStateStyles(options.stateStyles)
    const configuredInteraction = validateInteractionOptions(
      options.interaction,
    )
    const interaction = saved?.interaction ?? configuredInteraction
    const selectionMode =
      options.selectionMode === undefined
        ? 'single'
        : validateSelectionMode(options.selectionMode)
    const clearSelectionOnBlankClick = options.clearSelectionOnBlankClick
    if (
      clearSelectionOnBlankClick !== undefined &&
      typeof clearSelectionOnBlankClick !== 'boolean'
    ) {
      throw new TypeError(
        'CadCanvas clearSelectionOnBlankClick must be a boolean',
      )
    }
    const requestedViewport = parsePartialViewport(options.viewport)
    const background = options.background ?? '#ffffff'
    const backgroundRgb = parseCssColor(background)
    const autoInvertColor = validateAutoInvertColor(
      options.autoInvertColor,
      backgroundRgb,
    )
    const eventHandlers = validateEventHandlers(options.on)
    const entityRenderer = validateEntityRenderer(options.entityRenderer)
    if (options.drafting !== undefined) {
      if (!isRecord(options.drafting)) {
        throw new TypeError('CadCanvas drafting must be an object')
      }
      const { objectSnapEnabled, orthoEnabled } = options.drafting
      if (
        objectSnapEnabled !== undefined &&
        typeof objectSnapEnabled !== 'boolean'
      ) {
        throw new TypeError(
          'CadCanvas drafting.objectSnapEnabled must be boolean',
        )
      }
      if (orthoEnabled !== undefined && typeof orthoEnabled !== 'boolean') {
        throw new TypeError('CadCanvas drafting.orthoEnabled must be boolean')
      }
      this.objectSnapEnabled = objectSnapEnabled === true
      this.orthoEnabled = orthoEnabled === true
    }
    const workbenchOptions =
      typeof ui === 'object' ? (ui as CadWorkbenchOptions) : undefined
    const theme = workbenchOptions?.theme
    const moduleVisibilityFor = (module: CadWorkbenchModule) => {
      const config = workbenchOptions?.modules?.[module]
      return typeof config === 'object'
        ? config?.visible !== false
        : config !== false
    }
    this.settingsDefaults = {
      background,
      autoInvertColor: autoInvertColor.option,
      defaultStyle,
      stateStyles,
      lineWeightSettings,
      interaction: configuredInteraction,
      drafting: {
        objectSnapEnabled: this.objectSnapEnabled,
        orthoEnabled: this.orthoEnabled,
      },
      selectionMode,
      moduleVisibility: {
        menu: moduleVisibilityFor('menu'),
        toolbar: moduleVisibilityFor('toolbar'),
        inspector: moduleVisibilityFor('inspector'),
        statusBar: moduleVisibilityFor('statusBar'),
      },
      locale: workbenchOptions?.locale ?? 'en',
      theme: { colorScheme: theme?.colorScheme, colors: { ...theme?.colors } },
    }
    this.objectSnapEnabled =
      saved?.drafting?.objectSnapEnabled ?? this.objectSnapEnabled
    this.orthoEnabled = saved?.drafting?.orthoEnabled ?? this.orthoEnabled
    for (const action of createCadBuiltInActions()) {
      this.actionRegistry.register(action)
    }
    if (options.contextMenuButtons !== undefined) {
      if (!Array.isArray(options.contextMenuButtons)) {
        throw new TypeError('CadCanvas contextMenuButtons must be an array')
      }
      for (const button of options.contextMenuButtons) {
        this.contextMenuRegistry.register(button)
      }
    }
    if (options.actions !== undefined) {
      if (!Array.isArray(options.actions)) {
        throw new TypeError('CadCanvas actions must be an array')
      }
      for (const action of options.actions) this.registerAction(action)
    }
    const layers = prepareInitialLayers(options.layers)
    this.dimensionStyles = normalizeCadDimensionStyles(options.dimensionStyles)
    const organization = prepareInitialOrganization(
      baseEntities,
      options,
      layers,
      this.dimensionStyles,
    )
    const entities = organization.entities
    this.activeDimensionStyleId = requireDimensionStyle(
      this.dimensionStyles,
      options.activeDimensionStyleId === undefined
        ? CAD_STANDARD_DIMENSION_STYLE_ID
        : readNonEmptyString(
            options.activeDimensionStyleId,
            'Dimension style id',
          ),
    ).id
    bindDimensionStyles(entities, this.dimensionStyles)
    for (const block of organization.blocks.values()) {
      validateDimensionStyles(block.entities, this.dimensionStyles)
    }

    const restoredBackground = saved?.background ?? background
    const restoredBackgroundRgb =
      saved?.background === undefined
        ? backgroundRgb
        : parseCssColor(restoredBackground)
    const restoredAutoInvertColor =
      saved?.autoInvertColor === undefined && saved?.background === undefined
        ? autoInvertColor
        : validateAutoInvertColor(
            saved.autoInvertColor ?? autoInvertColor.option,
            restoredBackgroundRgb,
          )
    const host = document.createElement('div')
    host.dataset.cadCanvas = 'true'
    host.style.position = 'relative'
    host.style.width = '100%'
    host.style.height = '100%'
    host.style.overflow = 'hidden'
    host.style.userSelect = 'none'
    host.style.touchAction = 'none'
    host.style.backgroundColor = restoredBackground

    const hasUi = ui === true || (ui !== undefined && ui !== false)
    const root = hasUi ? document.createElement('div') : host
    if (hasUi) {
      root.className = 'cad-workbench-shell'
      root.style.width = '100%'
      root.style.height = '100%'
      root.append(host)
    }
    container.appendChild(root)
    const size = measureHost(host)

    let leafer: Leafer
    try {
      leafer = new Leafer({
        view: host,
        width: size.width,
        height: size.height,
        fill: restoredBackground,
        type: 'design',
        zoom: {
          min: MIN_CAD_ZOOM,
          max: MAX_CAD_ZOOM,
          disabled: !interaction.zoom,
        },
        move: {
          disabled: !interaction.pan,
          holdSpaceKey: false,
          holdMiddleKey: true,
          holdRightKey: false,
          drag: false,
          scroll: false,
        },
        wheel: {
          disabled: !interaction.zoom,
          zoomMode: 'mouse',
          zoomSpeed: 0.05,
          getMove: () => ({ x: 0, y: 0 }),
        },
        pointer: {
          // Keep the browser menu available when CadCanvas has no visible
          // items. onContextMenu calls preventDefault() when data is emitted.
          preventDefaultMenu: false,
        },
      })
    } catch (error) {
      root.remove()
      throw error
    }

    this.host = host
    this.root = root
    this.leafer = leafer
    this._id = id
    this._documentProperties = documentProperties
    this.entities = entities
    this.bindIdentityListeners(entities)
    this.layers = layers
    this.blockReferences = new Map(organization.blockInstances)
    this.defaultStyle = saved?.defaultStyle ?? defaultStyle
    this.lineWeightSettings = saved?.lineWeightSettings ?? lineWeightSettings
    this.stateStyles = saved?.stateStyles ?? stateStyles
    this.autoInvertColor = restoredAutoInvertColor.option
    this.autoInvertReferenceRgb = restoredAutoInvertColor.referenceRgb
    this.autoInvertThreshold = restoredAutoInvertColor.threshold
    this.backgroundRgb = restoredBackgroundRgb
    this.interaction = interaction
    this.selectionMode = saved?.selectionMode ?? selectionMode
    this.clearSelectionOnBlankClick = clearSelectionOnBlankClick ?? true
    this.eventHandlers = eventHandlers
    this.entityRenderer = entityRenderer
    this.blockDefinitions = organization.blocks
    this.nextGroupNumber = organization.nextGroupNumber
    this.nextBlockInstanceNumber = organization.nextBlockInstanceNumber
    this.syncBlockReferences()
    this.viewportWidth = size.width
    this.viewportHeight = size.height

    this.worldLayer = new Group()
    this.overlayLayer = new Group({ hittable: false })
    this.viewportLayer = new Group()
    this.viewportLayer.add(this.worldLayer)
    this.viewportLayer.add(this.overlayLayer)
    leafer.add(this.viewportLayer)
    // Point the viewport plugin at our Y-up layer instead of the Leafer root.
    leafer.zoomLayer = this.viewportLayer
    this.lastViewport = this.getViewport()
    try {
      this.renderEntities()
      if (ui === true || (ui !== undefined && ui !== false)) {
        this.workbenchMount = mountCadWorkbench(
          root,
          host,
          this,
          () => this.getVisibleSceneBounds(),
          restoreWorkbenchOptions(ui === true ? {} : ui, this.persistence),
          {
            setCommandSelection: (active) => {
              this.commandSelection = active
            },
            begin: () => {
              const gesture = this.gesture
              if (gesture)
                this.cancelActiveGesture(
                  gesture,
                  gesture.lastEvent,
                  gesture.lastPointer,
                )
            },
            resolve: (x, y, anchor, shift, polylinePoints) => {
              const { point } = this.pointerInfo(x, y)
              const snap = this.objectSnapEnabled
                ? findObjectSnaps(
                    this.snapReferences(undefined, polylinePoints),
                    point,
                    SNAP_RADIUS / this.getViewport().zoom,
                  )[0]
                : undefined
              if (snap) return { point: snap.point, snapped: true }
              const constrained: CadPoint =
                anchor && (this.orthoEnabled || shift)
                  ? Math.abs(point[0] - anchor[0]) >=
                    Math.abs(point[1] - anchor[1])
                    ? [point[0], anchor[1]]
                    : [anchor[0], point[1]]
                  : point
              return { point: constrained, snapped: false }
            },
            pickTangent: (x, y) =>
              nearestTangentTarget(
                this.tangentReferences(),
                this.pointerInfo(x, y).point,
                SNAP_RADIUS / this.getViewport().zoom,
              ),
            pickEntity: (x, y) => {
              const { point } = this.pointerInfo(x, y)
              const hit = this.findHitTarget(point)
              return hit ? { id: hit.entity.id, point } : undefined
            },
          },
          {
            inspectorLayout: {
              initial: saved?.inspectorLayout,
              onChange: (inspectorLayout) =>
                this.persistence?.update({ inspectorLayout }),
            },
            inspectorTab: {
              initial: saved?.inspectorTab,
              onChange: (inspectorTab) =>
                this.persistence?.update({ inspectorTab }),
              sections: {
                initial: saved?.inspectorSectionStates,
                onChange: (inspectorSectionStates) =>
                  this.persistence?.update({ inspectorSectionStates }),
              },
            },
            onLocaleChange: (locale) => this.persistence?.update({ locale }),
            onThemeChange: (theme) => this.persistence?.update({ theme }),
          },
        )
        this.handleHostResize()
      }
    } catch (error) {
      // A custom renderer can throw or return an invalid value during the
      // first render. Do not leave an owned host behind in that case.
      this.workbenchMount?.destroy()
      leafer.destroy(true)
      root.remove()
      throw error
    }

    if (requestedViewport !== undefined) {
      this.applyViewport({
        center: requestedViewport.center ?? [0, 0],
        zoom: requestedViewport.zoom ?? 1,
      })
    } else {
      this.fitToView()
    }

    for (const name of EVENT_NAMES) {
      const handler = this.eventHandlers[name]
      if (handler !== undefined) {
        this.on(
          name,
          handler as unknown as CadCanvasEventHandler<CadCanvasEventName>,
        )
      }
    }
    this.bindInteractions()
    this.bindViewportEvents()

    this.resizeObserver = new ResizeObserver(() => {
      this.handleHostResize()
    })
    this.resizeObserver.observe(host)
  }

  /** Screen-space menus and inspector, when enabled through `options.ui`. */
  get workbench(): CadWorkbench | undefined {
    return this.workbenchMount
  }

  /** Stable id of this canvas document. A UUID is generated when omitted. */
  get id(): string {
    return this._id
  }

  /**
   * Reassigns this canvas, every layer, active entity, and block-local entity
   * to fresh UUIDs. Names, properties, geometry, and organization survive;
   * selection, hover, drag, and block membership references are remapped.
   */
  resetIds(): this {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('resetIds', () => this.resetIds())
    const hadClipboard = this.clipboard !== null
    this.clipboard = null
    const previousSelection = new Set(this.selection)
    this.finishGestureForRender()
    this.resettingIds = true
    try {
      this._id = createCadUuid(undefined, this._id)
      const usedLayerIds = new Set(
        [...this.layers.values()].map((layer) => layer.id),
      )
      for (const layer of this.layers.values()) {
        layer._resetIds(usedLayerIds)
        usedLayerIds.add(layer.id)
      }
      const usedEntityIds = new Set(this.entities.map((entity) => entity.id))
      for (const entity of this.entities) {
        entity._resetIds(usedEntityIds)
        usedEntityIds.add(entity.id)
      }
      this.blockDefinitions = new Map(
        [...this.blockDefinitions].map(([name, definition]) => [
          name,
          resetCadBlockDefinitionIds(definition, usedEntityIds),
        ]),
      )
    } finally {
      this.resettingIds = false
    }
    this.syncBlockReferences()
    this.refreshCursor()
    this.renderEntities()
    if (previousSelection.size > 0) {
      this.emitSelectionChange(previousSelection, this.selection, null)
    }
    if (hadClipboard) {
      this.emit('clipboardChange', {
        type: 'clipboardChange',
        action: 'resetIds',
        hasClipboard: false,
        entityIds: [],
        anchor: null,
      })
    }
    this.emit('documentChange', {
      type: 'documentChange',
      reason: 'resetIds',
      document: this.exportDocument(),
    })
    return this
  }

  /** Returns a detached copy of the custom document-level JSON data. */
  getDocumentProperties(): CadDocumentProperties {
    this.assertAlive()
    return cloneCadProperties(this._documentProperties, 'document properties')
  }

  /** Returns whether there is a committed drawing operation to undo. */
  canUndo(): boolean {
    this.assertAlive()
    return this.undoHistory.length > 0
  }

  /** Returns whether there is an undone drawing operation to reapply. */
  canRedo(): boolean {
    this.assertAlive()
    return this.redoHistory.length > 0
  }

  /** Undoes the last committed drawing operation, if any. */
  undo(originalEvent: Event | null = null): boolean {
    return this.replayHistory('undo', originalEvent)
  }

  /** Reapplies the last undone drawing operation, if any. */
  redo(originalEvent: Event | null = null): boolean {
    return this.replayHistory('redo', originalEvent)
  }

  /** Discards undo and redo entries without changing the drawing. */
  clearHistory(): void {
    this.assertAlive()
    if (this.recordingHistory || this.restoringHistory) return
    if (!this.canUndo() && !this.canRedo()) return
    this.undoHistory.length = 0
    this.redoHistory.length = 0
    this.emitHistoryChange('clear', null, null)
  }

  /**
   * Groups synchronous drawing changes as one undo step. Nested calls join
   * the outer operation; this does not roll back a callback that throws.
   */
  runOperation<T>(operation: string, callback: () => T): T {
    this.assertAlive()
    return this.recordOperation(
      readNonEmptyString(operation, 'Operation name'),
      callback,
    )
  }

  private recordOperation<T>(
    operation: string,
    callback: () => T,
    originalEvent: Event | null = null,
  ): T {
    if (this.restoringHistory) {
      throw new Error('Cannot edit the drawing while restoring history')
    }
    if (this.recordingHistory) return callback()
    const before = this.captureHistorySnapshot()
    this.recordingHistory = true
    let result: T
    try {
      result = callback()
    } catch (error) {
      // A listener can throw after mutation, or a batch can partially succeed.
      // Preserve its original error, but still allow the applied edit to be undone.
      try {
        this.finishHistoryOperation(operation, before, originalEvent)
      } catch {
        /* Preserve the error from the operation. */
      }
      throw error
    } finally {
      this.recordingHistory = false
    }
    this.finishHistoryOperation(operation, before, originalEvent)
    return result
  }

  private captureHistorySnapshot(): CadHistorySnapshot {
    const preview =
      this.gesture?.kind === 'entity' && this.gesture.dragging
        ? this.gesture.originalData
        : undefined
    return {
      id: this._id,
      properties: this.getDocumentProperties(),
      entities: this.entities.map(
        (entity) => preview?.get(entity.id) ?? entity.toObject(),
      ),
      layers: [...this.layers.values()].map((layer) => layer.toObject()),
      blocks: this.getBlocks(),
      instances: this.getBlockInstances(),
      dimensionStyles: this.getDimensionStyles(),
      activeDimensionStyleId: this.activeDimensionStyleId,
    }
  }

  private finishHistoryOperation(
    operation: string,
    before: CadHistorySnapshot,
    originalEvent: Event | null,
  ): void {
    this.recordingHistory = false
    if (this.destroyed) return
    const after = this.captureHistorySnapshot()
    if (equalCadHistoryData(before, after)) return
    const previous = this.undoHistory.at(-1)?.after
    const share = (
      snapshot: CadHistorySnapshot,
      source: CadHistorySnapshot,
    ) => {
      if (equalCadHistoryData(snapshot, source)) return source
      snapshot.entities = shareCadHistoryRecords(
        snapshot.entities,
        source.entities,
        (entity) => entity.id,
      )
      snapshot.layers = shareCadHistoryRecords(
        snapshot.layers,
        source.layers,
        (layer) => layer.id,
      )
      snapshot.blocks = shareCadHistoryRecords(
        snapshot.blocks,
        source.blocks,
        (block) => block.name,
      )
      snapshot.instances = shareCadHistoryRecords(
        snapshot.instances,
        source.instances,
        (instance) => instance.id,
      )
      snapshot.dimensionStyles = shareCadHistoryRecords(
        snapshot.dimensionStyles,
        source.dimensionStyles,
        (style) => style.id,
      )
      return snapshot
    }
    const base = previous ? share(before, previous) : before
    this.undoHistory.push({
      operation,
      before: base,
      after: share(after, base),
    })
    if (this.undoHistory.length > CAD_HISTORY_LIMIT) this.undoHistory.shift()
    this.redoHistory.length = 0
    this.emitHistoryChange('commit', operation, originalEvent)
  }

  private emitHistoryChange(
    action: CadHistoryChangeAction,
    operation: string | null,
    originalEvent: Event | null,
  ): void {
    this.emit('historyChange', {
      type: 'historyChange',
      action,
      operation,
      canUndo: this.canUndo(),
      canRedo: this.canRedo(),
      originalEvent,
    })
  }

  private replayHistory(
    action: 'undo' | 'redo',
    originalEvent: Event | null,
  ): boolean {
    this.assertAlive()
    if (this.recordingHistory || this.restoringHistory) return false
    const source = action === 'undo' ? this.undoHistory : this.redoHistory
    const target = action === 'undo' ? this.redoHistory : this.undoHistory
    const entry = source.at(-1)
    if (!entry) return false
    this.restoringHistory = true
    try {
      this.finishGestureForRender()
      const previous = this.captureHistorySnapshot()
      const next = action === 'undo' ? entry.before : entry.after
      const previousSelection = this.selection
      this.restoreHistorySnapshot(previous, next)
      source.pop()
      target.push(entry)
      this.emitHistoryReplayEvents(
        previous,
        next,
        action,
        entry.operation,
        originalEvent,
        previousSelection,
      )
    } finally {
      this.restoringHistory = false
    }
    return true
  }

  private restoreHistorySnapshot(
    previous: CadHistorySnapshot,
    snapshot: CadHistorySnapshot,
  ): void {
    const entities = createCadEntities(snapshot.entities)
    const styles = normalizeCadDimensionStyles(snapshot.dimensionStyles)
    bindDimensionStyles(entities, styles)
    if (this.clipboard !== null) {
      // Clipboard is not history, but a replayed rename must keep its references
      // in sync, including content copied after the original operation.
      const names = new Map(snapshot.layers.map(({ id, name }) => [id, name]))
      const renamed = new Map(
        previous.layers.flatMap(({ id, name }) => {
          const next = names.get(id)
          return next !== undefined && next !== name
            ? [[name, next] as const]
            : []
        }),
      )
      for (const item of [
        ...this.clipboard.entities,
        ...this.clipboard.instances,
      ]) {
        const name =
          item.layer === undefined ? undefined : renamed.get(item.layer)
        if (name !== undefined) item.layer = name
      }
    }
    this.unbindIdentityListeners(this.entities)
    this._id = snapshot.id
    this._documentProperties = structuredClone(snapshot.properties)
    this.entities = entities
    this.layers = new Map(
      snapshot.layers.map((layer) => [layer.name, new CadLayer(layer)]),
    )
    this.blockDefinitions = new Map(
      snapshot.blocks.map((block) => [block.name, cloneBlockDefinition(block)]),
    )
    this.blockReferences = new Map(
      snapshot.instances.map((instance) => [
        instance.id,
        cloneBlockInstance(instance),
      ]),
    )
    this.dimensionStyles = styles
    this.activeDimensionStyleId = snapshot.activeDimensionStyleId
    this.bindIdentityListeners(entities)
    const selected = entities.filter(
      (entity) =>
        this.selection.has(entity.id) &&
        this.isEntityRendered(entity) &&
        this.isEntityInteractive(entity),
    )
    const ids = new Set(selected.map((entity) => entity.id))
    this.selection = new Set(
      expandSelectionUnitIds(
        entities,
        [...this.selection].filter((id) => ids.has(id)),
      ),
    )
    this.hoveredId = null
    this.hoveredIds.clear()
    this.pointerEntityId = null
    this.pointerInteraction = undefined
    this.refreshCursor()
    this.renderEntities()
  }

  private emitHistoryReplayEvents(
    previous: CadHistorySnapshot,
    next: CadHistorySnapshot,
    action: 'undo' | 'redo',
    operation: string,
    originalEvent: Event | null,
    previousSelection: ReadonlySet<string>,
  ): void {
    // As with listeners for a single event, one failing listener should not
    // prevent the other observers from learning about the committed state.
    let failure: { error: unknown } | undefined
    const notify = (callback: () => void) => {
      try {
        callback()
      } catch (error) {
        failure ??= { error }
      }
    }
    const oldEntities = new Map(
      previous.entities.map((entity) => [entity.id, entity]),
    )
    const newEntities = new Map(
      next.entities.map((entity) => [entity.id, entity]),
    )
    const addedIds = next.entities
      .filter((entity) => !oldEntities.has(entity.id))
      .map((entity) => entity.id)
    const removedIds = previous.entities
      .filter((entity) => !newEntities.has(entity.id))
      .map((entity) => entity.id)
    const updatedIds = next.entities
      .filter((entity) => {
        const old = oldEntities.get(entity.id)
        return old !== undefined && !equalCadHistoryData(old, entity)
      })
      .map((entity) => entity.id)
    const survivingPrevious = previous.entities
      .filter((entity) => newEntities.has(entity.id))
      .map((entity) => entity.id)
    const survivingNext = next.entities
      .filter((entity) => oldEntities.has(entity.id))
      .map((entity) => entity.id)
    if (!equalCadHistoryData(survivingPrevious, survivingNext)) {
      const moved = new Set(
        survivingNext.filter((id, index) => id !== survivingPrevious[index]),
      )
      const updated = new Set(updatedIds)
      updatedIds.push(
        ...survivingNext.filter((id) => moved.has(id) && !updated.has(id)),
      )
    }
    if (addedIds.length || removedIds.length || updatedIds.length) {
      notify(() =>
        this.emitEntitiesChange(
          { addedIds, updatedIds, removedIds },
          originalEvent,
        ),
      )
    }
    if (
      previousSelection.size !== this.selection.size ||
      [...previousSelection].some((id) => !this.selection.has(id))
    ) {
      notify(() =>
        this.emitSelectionChange(
          previousSelection,
          this.selection,
          originalEvent,
        ),
      )
    }
    const oldLayers = new Map(previous.layers.map((layer) => [layer.id, layer]))
    const newLayers = new Map(next.layers.map((layer) => [layer.id, layer]))
    for (const id of new Set([...oldLayers.keys(), ...newLayers.keys()])) {
      const old = oldLayers.get(id)
      const layer = newLayers.get(id)
      if (equalCadHistoryData(old, layer)) continue
      notify(() =>
        this.emit('layersChange', {
          type: 'layersChange',
          action: old && layer ? 'update' : layer ? 'add' : 'remove',
          layer: new CadLayer((layer ?? old)!),
          previousLayer: old && layer ? new CadLayer(old) : null,
          layers: this.getLayers(),
        }),
      )
    }
    if (
      previous.activeDimensionStyleId !== next.activeDimensionStyleId ||
      !equalCadHistoryData(previous.dimensionStyles, next.dimensionStyles)
    ) {
      notify(() => this.emitDimensionStylesChange(action))
    }
    const oldBlocks = new Map(
      previous.blocks.map((block) => [block.name, block]),
    )
    const newBlocks = new Map(next.blocks.map((block) => [block.name, block]))
    const blockChange = (name: string, instance: CadBlockInstance | null) => {
      const block = newBlocks.get(name) ?? oldBlocks.get(name)
      if (!block) return
      notify(() =>
        this.emit('blocksChange', {
          type: 'blocksChange',
          action,
          name,
          block: cloneBlockDefinition(block),
          instance: instance && cloneBlockInstance(instance),
          affectedIds: instance ? [...instance.entityIds] : [],
        }),
      )
    }
    for (const name of new Set([...oldBlocks.keys(), ...newBlocks.keys()])) {
      if (!equalCadHistoryData(oldBlocks.get(name), newBlocks.get(name)))
        blockChange(name, null)
    }
    const oldInstances = new Map(
      previous.instances.map((instance) => [instance.id, instance]),
    )
    const newInstances = new Map(
      next.instances.map((instance) => [instance.id, instance]),
    )
    for (const id of new Set([
      ...oldInstances.keys(),
      ...newInstances.keys(),
    ])) {
      const old = oldInstances.get(id)
      const instance = newInstances.get(id) ?? old!
      if (!equalCadHistoryData(old, newInstances.get(id)))
        blockChange(instance.blockName, instance)
    }
    notify(() =>
      this.emit('documentChange', {
        type: 'documentChange',
        reason: action,
        document: this.exportDocument(),
      }),
    )
    notify(() => this.emitHistoryChange(action, operation, originalEvent))
    if (failure) throw failure.error
  }

  /** Atomically replaces the custom document-level JSON data. */
  setDocumentProperties(properties: CadDocumentProperties): void {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('setDocumentProperties', () =>
        this.setDocumentProperties(properties),
      )
    const next = cloneCadProperties(properties, 'document properties')
    this._documentProperties = next
    this.emit('documentChange', {
      type: 'documentChange',
      reason: 'properties',
      document: this.exportDocument(),
    })
  }

  /**
   * Creates an independent live canvas in `container`. Document state,
   * configuration, viewport, and organization are copied; listeners,
   * selection, hover, and gestures are not. `{ resetId: true }` reassigns all
   * document identities and remaps block membership in the copy.
   */
  clone(container: HTMLElement, options?: CadCloneOptions): CadCanvas {
    this.assertAlive()
    const resetId = readCadCloneOptions(options, 'Canvas')
    let document = this.exportDocument()
    if (resetId) document = resetCadDocumentIds(document)
    const copy = new CadCanvas(container, {
      id: document.canvasId,
      persistence: false,
      documentProperties: document.properties,
      dimensionStyles: this.getDimensionStyles(),
      activeDimensionStyleId: this.activeDimensionStyleId,
      // A live clone keeps rendering styles that are not in drawing files.
      entities: this.entities.map((entity, index) => ({
        ...entity.toObject(),
        id: document.entities[index]!.id,
      })),
      layers: document.layers,
      blocks: document.blocks.map((block) => ({
        ...block,
        entities: this.blockDefinitions
          .get(block.name)!
          .entities.map((entity, index) => ({
            ...entity,
            id: block.entities[index]!.id,
          })),
      })),
      background: this.host.style.backgroundColor || '#ffffff',
      autoInvertColor: this.getAutoInvertColor(),
      defaultStyle: this.getDefaultStyle(),
      lineWeightSettings: this.getLineWeightSettings(),
      stateStyles: this.getStateStyles(),
      entityRenderer: this.getEntityRenderer(),
      interaction: this.getInteractionOptions(),
      selectionMode: this.getSelectionMode(),
      clearSelectionOnBlankClick: this.clearSelectionOnBlankClick,
      viewport: this.getViewport(),
      contextMenuButtons: this.contextMenuRegistry.list(),
    })
    for (const id of CAD_BUILT_IN_ACTION_IDS) {
      if (!this.actionRegistry.has(id)) copy.unregisterAction(id)
    }
    for (const action of this.actionRegistry.list()) {
      if (!isCadBuiltInActionId(action.id)) copy.registerAction(action)
    }
    copy.blockReferences = new Map(
      document.blockInstances.map((instance) => [
        instance.id,
        cloneBlockInstance(instance),
      ]),
    )
    copy.syncBlockReferences()
    copy.renderEntities()
    copy.nextGroupNumber = this.nextGroupNumber
    copy.nextBlockInstanceNumber = this.nextBlockInstanceNumber
    return copy
  }

  /** Returns a validated, detached snapshot of the complete document. */
  exportDocument(): CadDocument {
    this.assertAlive()
    try {
      const properties = cloneCadProperties(
        this._documentProperties,
        'document properties',
      )
      const layers = [...this.layers.values()].map((layer) => layer.toObject())
      const blocks = [...this.blockDefinitions.values()].map((block) =>
        cloneBlockDefinition(block),
      )
      const blockInstances = [...this.blockReferences.values()].map(
        cloneBlockInstance,
      )
      const entities = this.entities.map((entity, index) => {
        try {
          return entity.toObject()
        } catch (error) {
          return exportSerializationError(error, `entities[${index}]`, true)
        }
      })
      return normalizeCadDocument({
        format: 'cad-canvas',
        version: 1,
        canvasId: this.id,
        properties,
        dimensionStyles: this.getDimensionStyles(),
        activeDimensionStyleId: this.activeDimensionStyleId,
        layers,
        blocks,
        blockInstances,
        entities,
      })
    } catch (error) {
      if (error instanceof CadDocumentError) throw error
      return exportSerializationError(error, '$')
    }
  }

  /** Serializes the complete document as portable, indented JSON text. */
  exportToJson(): string {
    this.assertAlive()
    return serializeCadDocument(this.exportDocument())
  }

  /**
   * Validates and atomically replaces the document. Styling, interaction
   * options, listeners, and the host element are preserved. On success the
   * view is fitted when visible geometry exists. `resetId` additionally
   * reassigns every document, layer, entity, and block-local entity id.
   */
  importDocument(document: CadDocument, options?: CadImportOptions): void {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('importDocument', () =>
        this.importDocument(document, options),
      )
    const resetId = readCadCloneOptions(options, 'Document import')
    const normalized = normalizeCadDocument(document)
    const nextDocument = resetId ? resetCadDocumentIds(normalized) : normalized
    const layers = new Map<string, CadLayer>()
    for (const data of nextDocument.layers) {
      layers.set(data.name, new CadLayer(data))
    }
    const blocks = new Map<string, CadBlockDefinition>()
    for (const block of nextDocument.blocks) {
      blocks.set(block.name, cloneBlockDefinition(block))
    }
    const references = new Map<string, CadBlockInstance>()
    for (const instance of nextDocument.blockInstances) {
      references.set(instance.id, cloneBlockInstance(instance))
    }
    const entities = createCadEntities(nextDocument.entities)
    const dimensionStyles = normalizeCadDimensionStyles(
      nextDocument.dimensionStyles,
    )
    bindDimensionStyles(entities, dimensionStyles)
    // Everything above is validated and detached. The remaining operations
    // cannot reject the new document.
    this.finishGestureForRender()
    const previousSelection = this.selection
    this.unbindIdentityListeners(this.entities)
    this._id = nextDocument.canvasId
    this._documentProperties = cloneCadProperties(
      nextDocument.properties,
      'document properties',
    )
    this.layers = layers
    this.blockDefinitions = blocks
    this.blockReferences = references
    this.dimensionStyles = dimensionStyles
    this.activeDimensionStyleId =
      nextDocument.activeDimensionStyleId ?? CAD_STANDARD_DIMENSION_STYLE_ID
    this.entities = entities
    this.bindIdentityListeners(entities)
    this.nextGroupNumber = 1
    this.nextBlockInstanceNumber = 1
    this.selection = new Set()
    this.hoveredId = null
    this.hoveredIds = new Set()
    this.pointerInteraction = undefined
    this.pointerEntityId = null
    this.draggingIds = new Set()
    this.marqueePreview = null
    this.ignoreClick = false
    this.clipboard = null
    this.refreshCursor()
    this.renderEntities()
    if (previousSelection.size > 0) {
      this.emitSelectionChange(previousSelection, this.selection, null)
    }
    this.fitToView()
    this.emit('clipboardChange', {
      type: 'clipboardChange',
      action: 'import',
      hasClipboard: false,
      entityIds: [],
      anchor: null,
    })
    this.emitDimensionStylesChange('import')
    this.emit('documentChange', {
      type: 'documentChange',
      reason: 'import',
      document: this.exportDocument(),
    })
  }

  /** Strictly parses version-1 JSON and imports it atomically. */
  importJson(json: string, options?: CadImportOptions): void {
    this.assertAlive()
    const resetId = readCadCloneOptions(options, 'Document import')
    const document = parseCadDocument(json)
    this.importDocument(document, { resetId })
  }

  /**
   * Subscribes to a built-in or application-defined event. Returns an
   * unsubscribe function. Handlers run in registration order; a listener
   * registered with `once` is removed before it is called.
   */
  on<T extends string>(
    type: T,
    listener: CadCanvasEventHandler<T>,
  ): () => void {
    this.assertAlive()
    return this.eventEmitter.on<T>(
      type,
      listener as unknown as (event: T) => void,
    )
  }

  /** Subscribes until the next dispatch of `type`, then removes the listener. */
  once<T extends string>(
    type: T,
    listener: CadCanvasEventHandler<T>,
  ): () => void {
    this.assertAlive()
    return this.eventEmitter.once<T>(
      type,
      listener as unknown as (event: T) => void,
    )
  }

  /** Removes a previously registered listener. Safe to call after destroy. */
  off<T extends string>(type: T, listener?: CadCanvasEventHandler<T>): void {
    this.eventEmitter.off(
      type,
      listener as ((event: unknown) => void) | undefined,
    )
  }

  /** Dispatches an event to its current listeners. Built-in events are emitted internally. */
  emit<T extends string>(type: T, event?: CadCanvasEventFor<T>): void {
    this.assertAlive()
    if (event !== undefined && !isRecord(event)) {
      throw new TypeError('CadCanvas event payload must be an object')
    }
    this.eventEmitter.emit<T>(type, {
      ...(event ?? {}),
      type,
    } as unknown as T)
  }

  /** Replaces all entities while preserving the current viewport. */
  render(entities: readonly CadEntityInput[]): void {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('render', () => this.render(entities))
    const next = createCadEntities(entities)
    assertKnownLayers(next, this.layers)
    bindDimensionStyles(next, this.dimensionStyles)
    this.finishGestureForRender()

    this.unbindIdentityListeners(this.entities)
    this.entities = next
    this.bindIdentityListeners(next)
    this.syncBlockReferences()
    const visibleEntities = next.filter((entity) =>
      this.isEntityRendered(entity),
    )
    const liveIds = new Set(visibleEntities.map((entity) => entity.id))
    const previousSelection = this.selection
    const nextSelection = new Set(
      expandSelectionUnitIds(
        this.entities,
        [...previousSelection].filter((id) => liveIds.has(id)),
      ),
    )
    this.selection = nextSelection
    if (this.hoveredId !== null) {
      const hovered = this.getEntityById(this.hoveredId)
      if (
        hovered !== undefined &&
        liveIds.has(hovered.id) &&
        this.canEntityHover(hovered)
      ) {
        this.hoveredIds = new Set(this.getUnitIds(hovered))
      } else {
        this.hoveredId = null
        this.hoveredIds = new Set()
      }
    }
    this.refreshCursor()
    this.renderEntities()

    if (
      nextSelection.size !== previousSelection.size ||
      [...previousSelection].some((id) => !nextSelection.has(id))
    ) {
      this.emitSelectionChange(previousSelection, nextSelection, null)
    }
    this.emit('documentChange', {
      type: 'documentChange',
      reason: 'render',
      document: this.exportDocument(),
    })
  }

  /** Returns deep copies of the entities owned by this canvas. */
  getEntities(): CadEntity[] {
    this.assertAlive()
    return this.entities.map((entity) => entity.clone())
  }

  /**
   * Registers a custom entity context-menu button (or submenu). Returns an
   * idempotent unregister function. The menu is rebuilt on the next open.
   */
  registerContextMenuButton(
    button: CadContextMenuButton,
    options: CadRegisterContextMenuButtonOptions = {},
  ): () => void {
    this.assertAlive()
    if (!isRecord(options)) {
      throw new TypeError(
        'CadCanvas context menu registration options must be an object',
      )
    }
    const before = new Set(this.contextMenuRegistry.listIds())
    const dispose = this.contextMenuRegistry.register(button, options)
    const addedIds = this.contextMenuRegistry
      .listIds()
      .filter((id) => !before.has(id))
    for (const id of addedIds) {
      if (this.actionRegistry.has(id)) {
        dispose()
        throw new RangeError(
          `Context menu button id "${id}" is already used by an action`,
        )
      }
    }
    const registeredId = addedIds[0] ?? button.id.trim()
    this.emit('contextMenuButtonsChange', {
      type: 'contextMenuButtonsChange',
      action: 'register',
      id: registeredId,
      buttons: snapshotContextMenuButtons(this.contextMenuRegistry.list()),
    })
    let active = true
    return () => {
      if (!active || !dispose()) return
      active = false
      this.emit('contextMenuButtonsChange', {
        type: 'contextMenuButtonsChange',
        action: 'unregister',
        id: registeredId,
        buttons: snapshotContextMenuButtons(this.contextMenuRegistry.list()),
      })
    }
  }

  /** Removes a custom button or submenu by id. Returns whether it existed. */
  unregisterContextMenuButton(id: string): boolean {
    this.assertAlive()
    const removed = this.contextMenuRegistry.unregister(id)
    if (removed) {
      this.emit('contextMenuButtonsChange', {
        type: 'contextMenuButtonsChange',
        action: 'unregister',
        id: id.trim(),
        buttons: snapshotContextMenuButtons(this.contextMenuRegistry.list()),
      })
    }
    return removed
  }

  /**
   * Resolves the built-in and custom context-menu entries for a context as
   * serialisable data. No UI is created and no DOM is touched.
   */
  getContextMenuData(context: CadContextMenuContext): CadContextMenuData {
    this.assertAlive()
    return resolveCadContextMenuData(context, this.contextMenuButtons())
  }

  /**
   * Executes one resolved context-menu entry by id. Returns `false` when the
   * entry is unavailable or disabled. This is what an externally rendered
   * menu calls after the user chooses an item.
   */
  invokeContextMenuAction(id: string, context: CadContextMenuContext): boolean {
    this.assertAlive()
    return invokeCadContextMenuAction(id, context, this.contextMenuButtons())
  }

  private contextMenuButtons(): CadContextMenuButton[] {
    return [
      ...this.contextMenuRegistry.list(),
      ...this.actionRegistry.menuButtons(),
    ]
  }

  /**
   * Registers an action with an optional keyboard shortcut. The action is
   * also added to the context menu when `contextMenu` is truthy, with optional
   * per-menu overrides. The returned idempotent function removes only this
   * registration.
   */
  registerAction(config: CadActionConfig): () => boolean {
    this.assertAlive()
    const id =
      isRecord(config) && typeof config.id === 'string' ? config.id.trim() : ''
    if (id) {
      if (isReservedCadContextMenuId(id)) {
        throw new RangeError(
          `CadCanvas action id "${id}" is reserved for a built-in context menu item`,
        )
      }
      if (this.contextMenuRegistry.listIds().includes(id)) {
        throw new RangeError(
          `CadCanvas action id "${id}" is already used by a context menu button`,
        )
      }
    }
    const dispose = this.actionRegistry.register(config)
    const registeredId = id || config.id.trim()
    this.emit('actionsChange', {
      type: 'actionsChange',
      action: 'register',
      id: registeredId,
      actions: this.getActions(),
    })
    let active = true
    return () => {
      if (!active || !dispose()) return false
      active = false
      this.emit('actionsChange', {
        type: 'actionsChange',
        action: 'unregister',
        id: registeredId,
        actions: this.getActions(),
      })
      return true
    }
  }

  /** Removes an action and its shortcut. Returns whether it existed. */
  unregisterAction(id: string): boolean {
    this.assertAlive()
    const removed = this.actionRegistry.unregister(id)
    if (removed) {
      this.emit('actionsChange', {
        type: 'actionsChange',
        action: 'unregister',
        id: id.trim(),
        actions: this.getActions(),
      })
    }
    return removed
  }

  /** Returns detached copies of all registered action configs in order. */
  getActions(): CadActionConfig[] {
    this.assertAlive()
    return this.actionRegistry.list()
  }

  /** Returns a detached copy of one live entity, or `undefined` when unknown. */
  getEntity(id: string): CadEntity | undefined {
    this.assertAlive()
    const entityId = readNonEmptyString(id, 'Entity id')
    return this.entities.find((entity) => entity.id === entityId)?.clone()
  }

  /** Adds one validated entity and returns a detached copy of the stored entity. */
  addEntity(entity: CadEntityInput): CadEntity {
    const added = this.addEntities([entity])
    return added[0] as CadEntity
  }

  /**
   * Atomically adds validated entities. Explicit ids must be unique, layers
   * must exist, and organization metadata must point at a real group or block.
   * New group ids need at least two entities in the same call.
   */
  addEntities(entities: readonly CadEntityInput[]): CadEntity[] {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('addEntities', () =>
        this.addEntities(entities),
      )
    if (!Array.isArray(entities)) {
      throw new TypeError('CadCanvas addEntities expects an array')
    }
    const added = createCadEntities(entities)
    if (added.length === 0) return []
    assertKnownLayers(added, this.layers)
    const existingIds = new Set(this.entities.map((entity) => entity.id))
    for (const entity of added) {
      if (existingIds.has(entity.id)) {
        throw new RangeError(`CAD entity id "${entity.id}" already exists`)
      }
    }
    this.validateAddedOrganization(added)
    bindDimensionStyles(added, this.dimensionStyles)

    this.finishGestureForRender()
    this.entities.push(...added)
    this.bindIdentityListeners(added)
    this.syncBlockReferences()
    this.syncUnitsAfterOrganizationChange()
    this.emitEntitiesChange({ addedIds: added.map((entity) => entity.id) })
    return added.map((entity) => entity.clone())
  }

  /**
   * Replaces an entity's data in place while preserving its id, positions in
   * the list, group, and block membership. To reorganize entities use
   * `group`, `ungroup`, and `explodeBlock` instead of changing the
   * organization fields from an update object.
   */
  updateEntity(id: string, entity: CadEntityInput): CadEntity {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('updateEntity', () =>
        this.updateEntity(id, entity),
      )
    const entityId = readNonEmptyString(id, 'Entity id')
    const index = this.entities.findIndex(
      (candidate) => candidate.id === entityId,
    )
    if (index < 0) throw new RangeError(`Unknown CAD entity id "${entityId}"`)
    if (!isRecord(entity)) {
      throw new TypeError(
        'CadCanvas updateEntity expects an entity input object',
      )
    }
    const current = this.entities[index] as CadEntity
    const readable = entity as unknown as { toObject?: () => CadEntityData }
    const data = (
      typeof readable.toObject === 'function'
        ? { ...readable.toObject() }
        : { ...(entity as unknown as Record<string, unknown>) }
    ) as Record<string, unknown>
    if (data.id === undefined) data.id = entityId
    if (data.id !== entityId) {
      throw new RangeError(
        `Entity id is immutable in updateEntity: expected "${entityId}", received "${String(data.id)}"`,
      )
    }
    for (const field of ['groupId', 'blockInstanceId', 'blockName'] as const) {
      const incoming = data[field]
      const existing = current[field]
      if (incoming !== undefined && incoming !== existing) {
        throw new RangeError(
          `Entity "${entityId}" ${field} cannot be changed by updateEntity; use group, ungroup, or explodeBlock`,
        )
      }
      if (incoming === undefined && existing !== undefined)
        data[field] = existing
    }
    const updated = createCadEntities([
      data as unknown as CadEntityInput,
    ])[0] as CadEntity
    assertKnownLayers([updated], this.layers)
    bindDimensionStyles([updated], this.dimensionStyles)

    this.finishGestureForRender()
    this.unbindIdentityListeners([current])
    this.entities[index] = updated
    this.bindIdentityListeners([updated])
    this.syncBlockReferences()
    this.syncUnitsAfterOrganizationChange()
    this.emitEntitiesChange({ updatedIds: [entityId] })
    return updated.clone()
  }

  /** Deletes one entity. Returns `false` when the id is not present. */
  removeEntity(id: string): boolean {
    this.assertAlive()
    const entityId = readNonEmptyString(id, 'Entity id')
    return this.removeEntities([entityId]).length > 0
  }

  /**
   * Deletes several entities atomically. Unknown ids are ignored, removed ids
   * are returned in entity-list order, and an emptied group or partially
   * removed block instance is dissolved without touching survivor geometry.
   */
  removeEntities(ids: readonly string[]): string[] {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('removeEntities', () =>
        this.removeEntities(ids),
      )
    if (!Array.isArray(ids)) {
      throw new TypeError(
        'CadCanvas removeEntities expects an array of entity ids',
      )
    }
    const requested = new Set<string>()
    for (const id of ids) requested.add(readNonEmptyString(id, 'Entity id'))
    if (requested.size === 0) return []
    const removed = this.entities.filter((entity) => requested.has(entity.id))
    if (removed.length === 0) return []
    const removedIds = removed.map((entity) => entity.id)
    const removedSet = new Set(removedIds)
    const affectedGroupIds = new Set<string>()
    const affectedInstanceIds = new Set<string>()
    for (const entity of removed) {
      if (entity.groupId !== undefined) affectedGroupIds.add(entity.groupId)
      if (entity.blockInstanceId !== undefined) {
        affectedInstanceIds.add(entity.blockInstanceId)
      }
    }

    this.finishGestureForRender()
    const previousSelection = new Set(this.selection)
    this.unbindIdentityListeners(removed)
    this.entities = this.entities.filter((entity) => !removedSet.has(entity.id))

    const groupSizes = new Map<string, number>()
    for (const entity of this.entities) {
      if (entity.groupId !== undefined) {
        groupSizes.set(
          entity.groupId,
          (groupSizes.get(entity.groupId) ?? 0) + 1,
        )
      }
    }
    for (const entity of this.entities) {
      if (
        entity.groupId !== undefined &&
        affectedGroupIds.has(entity.groupId) &&
        (groupSizes.get(entity.groupId) ?? 0) < 2
      ) {
        entity.groupId = undefined
      }
      const instanceId = entity.blockInstanceId
      if (instanceId !== undefined && affectedInstanceIds.has(instanceId)) {
        const reference = this.blockReferences.get(instanceId)
        this.materializeBlockAppearance(entity, reference)
        entity.blockInstanceId = undefined
        entity.blockName = undefined
      }
    }
    this.syncBlockReferences()

    const nextSelection = new Set(
      expandSelectionUnitIds(
        this.entities,
        [...previousSelection].filter((id) => !removedSet.has(id)),
      ),
    )
    this.selection = nextSelection
    if (this.hoveredId !== null) {
      const hovered = this.getEntityById(this.hoveredId)
      if (
        hovered === undefined ||
        !this.isEntityRendered(hovered) ||
        !this.canEntityHover(hovered)
      ) {
        this.hoveredId = null
        this.hoveredIds = new Set()
      } else {
        this.hoveredIds = new Set(this.getUnitIds(hovered))
      }
    }
    this.refreshCursor()
    this.renderEntities()
    this.emitEntitiesChange({ removedIds })
    if (
      previousSelection.size !== nextSelection.size ||
      [...previousSelection].some((id) => !nextSelection.has(id))
    ) {
      this.emitSelectionChange(previousSelection, nextSelection, null)
    }
    return removedIds
  }

  /** Returns whether the canvas has an entity clipboard snapshot. */
  hasClipboard(): boolean {
    this.assertAlive()
    return this.clipboard !== null
  }

  /** Empties the internal entity clipboard without changing the document. */
  clearClipboard(): void {
    this.assertAlive()
    if (this.clipboard === null) return
    this.clipboard = null
    this.emit('clipboardChange', {
      type: 'clipboardChange',
      action: 'clear',
      hasClipboard: false,
      entityIds: [],
      anchor: null,
    })
  }

  /**
   * Copies entities into the canvas's internal clipboard. Ids are expanded to
   * complete groups and block instances; `anchor` becomes the paste origin.
   * Returns the ids that were copied in entity-list order.
   */
  copyEntities(ids: readonly string[], anchor: CadPoint = [0, 0]): string[] {
    this.assertAlive()
    if (!Array.isArray(ids)) {
      throw new TypeError(
        'CadCanvas copyEntities expects an array of entity ids',
      )
    }
    const anchorPoint = readCadPointTuple(anchor, 'Clipboard anchor')
    const requested = new Set<string>()
    for (const id of ids) requested.add(readNonEmptyString(id, 'Entity id'))
    const seed = this.entities
      .filter((entity) => requested.has(entity.id))
      .map((entity) => entity.id)
    if (seed.length === 0) return []
    const expanded = new Set(expandSelectionUnitIds(this.entities, seed))
    const copied = this.entities.filter((entity) => expanded.has(entity.id))
    const instanceIds = new Set<string>()
    for (const entity of copied) {
      if (entity.blockInstanceId !== undefined)
        instanceIds.add(entity.blockInstanceId)
    }
    const instances: CadBlockInstance[] = []
    for (const instanceId of instanceIds) {
      const reference = this.blockReferences.get(instanceId)
      if (reference !== undefined) instances.push(cloneBlockInstance(reference))
    }
    this.clipboard = {
      anchor: [anchorPoint[0], anchorPoint[1]],
      entities: copied.map((entity) => entity.toObject()),
      instances,
    }
    const copiedIds = copied.map((entity) => entity.id)
    this.emit('clipboardChange', {
      type: 'clipboardChange',
      action: 'copy',
      hasClipboard: true,
      entityIds: [...copiedIds],
      anchor: [anchorPoint[0], anchorPoint[1]],
    })
    return copiedIds
  }

  /**
   * Pastes the clipboard at a CAD point, translating the copied geometry by
   * `point - anchor`. Copies receive fresh entity, group, and block-instance
   * ids and become the current selection. Returns the new ids.
   */
  pasteEntities(point: CadPoint): string[] {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('pasteEntities', () =>
        this.pasteEntities(point),
      )
    const target = readCadPointTuple(point, 'Paste point')
    if (this.clipboard === null) return []
    const snapshot: CadClipboardSnapshot = {
      anchor: [this.clipboard.anchor[0], this.clipboard.anchor[1]],
      entities: structuredClone(this.clipboard.entities),
      instances: structuredClone(this.clipboard.instances),
    }
    const dx = target[0] - snapshot.anchor[0]
    const dy = target[1] - snapshot.anchor[1]
    const translated = createCadEntities(snapshot.entities)
    for (const entity of translated) entity.translate(dx, dy)

    const usedIds = new Set(this.entities.map((entity) => entity.id))
    const usedGroupIds = new Set<string>()
    for (const entity of this.entities) {
      if (entity.groupId !== undefined) usedGroupIds.add(entity.groupId)
    }
    const usedInstanceIds = new Set(this.blockReferences.keys())
    const groupIdMap = new Map<string, string>()
    const instanceIdMap = new Map<string, string>()
    const instanceEntityIds = new Map<string, string[]>()

    const mapGroupId = (oldId: string): string => {
      const existing = groupIdMap.get(oldId)
      if (existing !== undefined) return existing
      let nextId: string
      do {
        nextId = `group-${this.nextGroupNumber}`
        this.nextGroupNumber += 1
      } while (usedGroupIds.has(nextId))
      usedGroupIds.add(nextId)
      groupIdMap.set(oldId, nextId)
      return nextId
    }
    const mapInstanceId = (oldId: string): string => {
      const existing = instanceIdMap.get(oldId)
      if (existing !== undefined) return existing
      let nextId: string
      do {
        nextId = `block-${this.nextBlockInstanceNumber}`
        this.nextBlockInstanceNumber += 1
      } while (usedInstanceIds.has(nextId))
      usedInstanceIds.add(nextId)
      instanceIdMap.set(oldId, nextId)
      return nextId
    }

    const nextData: CadEntityData[] = []
    const newIds: string[] = []
    for (const entity of translated) {
      const data = entity.toObject()
      const newId = createCadUuid(usedIds)
      usedIds.add(newId)
      data.id = newId
      if (data.groupId !== undefined) data.groupId = mapGroupId(data.groupId)
      if (data.blockInstanceId !== undefined) {
        const newInstanceId = mapInstanceId(data.blockInstanceId)
        data.blockInstanceId = newInstanceId
        const members = instanceEntityIds.get(newInstanceId) ?? []
        members.push(newId)
        instanceEntityIds.set(newInstanceId, members)
      }
      nextData.push(data)
      newIds.push(newId)
    }
    const pasted = createCadEntities(nextData)
    assertKnownLayers(pasted, this.layers)
    bindDimensionStyles(pasted, this.dimensionStyles)

    this.finishGestureForRender()
    const previousSelection = new Set(this.selection)
    for (const instance of snapshot.instances) {
      const newInstanceId = instanceIdMap.get(instance.id)
      if (newInstanceId === undefined) continue
      this.blockReferences.set(newInstanceId, {
        ...cloneBlockInstance(instance),
        id: newInstanceId,
        entityIds: instanceEntityIds.get(newInstanceId) ?? [],
      })
    }
    this.entities.push(...pasted)
    this.bindIdentityListeners(pasted)
    this.syncBlockReferences()
    this.selection = new Set(newIds)
    this.refreshCursor()
    this.renderEntities()
    this.emitEntitiesChange({ addedIds: newIds })
    this.emitSelectionChange(previousSelection, this.selection, null)
    return newIds
  }

  /** Returns detached copies of the drawing's named dimension styles. */
  getDimensionStyles(): CadDimensionStyleData[] {
    this.assertAlive()
    return [...this.dimensionStyles.values()].map((style) =>
      structuredClone(style),
    )
  }

  /** Returns a detached dimension style, or `undefined` for an unknown id. */
  getDimensionStyle(id: string): CadDimensionStyleData | undefined {
    this.assertAlive()
    const style = this.dimensionStyles.get(
      readNonEmptyString(id, 'Dimension style id'),
    )
    return style === undefined ? undefined : structuredClone(style)
  }

  /** Adds a named style without making it current. Names are case-insensitive. */
  addDimensionStyle(
    style: Omit<CadDimensionStyleData, 'id'> & { id?: string },
  ): CadDimensionStyleData {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('addDimensionStyle', () =>
        this.addDimensionStyle(style),
      )
    if (!isRecord(style))
      throw new TypeError('Dimension style must be an object')
    const id =
      style.id === undefined
        ? createCadUuid(this.dimensionStyles.keys())
        : style.id
    const next = normalizeCadDimensionStyle({ ...style, id })
    this.dimensionStyles = normalizeCadDimensionStyles([
      ...this.dimensionStyles.values(),
      next,
    ])
    const result = structuredClone(next)
    this.emitDimensionStylesChange('add', next.id)
    return result
  }

  /** Updates style fields and refreshes all referencing dimensions. */
  updateDimensionStyle(
    id: string,
    patch: Partial<Omit<CadDimensionStyleData, 'id'>>,
  ): CadDimensionStyleData {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('updateDimensionStyle', () =>
        this.updateDimensionStyle(id, patch),
      )
    const key = readNonEmptyString(id, 'Dimension style id')
    const previous = requireDimensionStyle(this.dimensionStyles, key)
    if (!isRecord(patch) || Object.hasOwn(patch, 'id')) {
      throw new TypeError(
        'Dimension style update must be an object without an id',
      )
    }
    if (
      key === CAD_STANDARD_DIMENSION_STYLE_ID &&
      Object.hasOwn(patch, 'name') &&
      patch.name !== previous.name
    ) {
      throw new RangeError('Cannot rename the Standard dimension style')
    }
    const next = normalizeCadDimensionStyle({ ...previous, ...patch, id: key })
    const nextStyles = normalizeCadDimensionStyles(
      [...this.dimensionStyles.values()].map((style) =>
        style.id === key ? next : style,
      ),
    )
    for (const block of this.blockDefinitions.values()) {
      validateDimensionStyles(block.entities, nextStyles)
    }
    if (this.clipboard !== null) {
      validateDimensionStyles(this.clipboard.entities, nextStyles)
    }
    const affected = this.entities.filter(
      (entity): entity is CadDimension =>
        entity instanceof CadDimension && entity.dimensionStyleId === key,
    )
    if (affected.length > 0) {
      this.finishGestureForRender()
      const previousStyles = this.dimensionStyles
      this.dimensionStyles = nextStyles
      try {
        for (const entity of affected) entity._setDimensionStyle(next)
        this.renderEntities()
      } catch (error) {
        this.dimensionStyles = previousStyles
        for (const entity of affected) entity._setDimensionStyle(previous)
        throw error
      }
    } else {
      this.dimensionStyles = nextStyles
    }
    const result = structuredClone(next)
    this.emitDimensionStylesChange('update', key)
    return result
  }

  /** Removes an unused, non-current user-defined style. */
  removeDimensionStyle(id: string): boolean {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('removeDimensionStyle', () =>
        this.removeDimensionStyle(id),
      )
    const key = readNonEmptyString(id, 'Dimension style id')
    if (!this.dimensionStyles.has(key)) return false
    if (key === CAD_STANDARD_DIMENSION_STYLE_ID) {
      throw new RangeError('Cannot remove the Standard dimension style')
    }
    if (key === this.activeDimensionStyleId) {
      throw new RangeError('Cannot remove the current dimension style')
    }
    const usesStyle = (entity: CadEntityData) =>
      entity.type === 'dimension' && entity.dimensionStyleId === key
    if (
      this.entities.some(
        (entity) =>
          entity instanceof CadDimension && entity.dimensionStyleId === key,
      ) ||
      [...this.blockDefinitions.values()].some((block) =>
        block.entities.some(usesStyle),
      ) ||
      this.clipboard?.entities.some(usesStyle)
    ) {
      throw new RangeError('Cannot remove a dimension style while it is in use')
    }
    this.dimensionStyles.delete(key)
    this.emitDimensionStylesChange('remove', key)
    return true
  }

  /** Returns the style id used when creating dimensions in the workbench. */
  getActiveDimensionStyleId(): string {
    this.assertAlive()
    return this.activeDimensionStyleId
  }

  /** Sets the current style for subsequently drawn workbench dimensions. */
  setActiveDimensionStyle(id: string): void {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('setActiveDimensionStyle', () =>
        this.setActiveDimensionStyle(id),
      )
    const key = readNonEmptyString(id, 'Dimension style id')
    requireDimensionStyle(this.dimensionStyles, key)
    if (key === this.activeDimensionStyleId) return
    this.activeDimensionStyleId = key
    this.emitDimensionStylesChange('set-active', key)
  }

  /** Assigns a style to editable dimensions, preserving per-entity overrides. */
  applyDimensionStyle(ids: readonly string[], styleId: string): string[] {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('applyDimensionStyle', () =>
        this.applyDimensionStyle(ids, styleId),
      )
    const style = requireDimensionStyle(
      this.dimensionStyles,
      readNonEmptyString(styleId, 'Dimension style id'),
    )
    if (!Array.isArray(ids))
      throw new TypeError('Expected an array of entity ids')
    const requested = new Set(
      ids.map((id) => readNonEmptyString(id, 'Entity id')),
    )
    const canApply = (entity: CadEntity): entity is CadDimension =>
      entity instanceof CadDimension &&
      requested.has(entity.id) &&
      entity.dimensionStyleId !== style.id &&
      this.isEntityInteractive(entity) &&
      (entity.blockInstanceId === undefined ||
        !this.layers.get(
          this.blockReferences.get(entity.blockInstanceId)?.layer ?? '0',
        )?.locked)
    if (!this.entities.some(canApply)) return []
    this.finishGestureForRender()
    const changes = new Map<number, CadDimension>()
    for (const [index, entity] of this.entities.entries()) {
      if (!canApply(entity)) continue
      const next = entity.clone()
      next.dimensionStyleId = style.id
      next._setDimensionStyle(style)
      changes.set(index, next)
    }
    if (changes.size === 0) return []
    const previous = this.entities
    this.entities = previous.map(
      (entity, index) => changes.get(index) ?? entity,
    )
    try {
      this.renderEntities()
    } catch (error) {
      this.entities = previous
      throw error
    }
    this.unbindIdentityListeners(
      [...changes.keys()].map((index) => previous[index]!),
    )
    this.bindIdentityListeners([...changes.values()])
    const updatedIds = [...changes.values()].map((entity) => entity.id)
    this.emitEntitiesChange({ updatedIds })
    return updatedIds
  }

  private emitDimensionStylesChange(
    action: CadDimensionStyleChangeEvent['action'],
    styleId?: string,
  ): void {
    this.emit('dimensionStyleChange', {
      type: 'dimensionStyleChange',
      action,
      ...(styleId === undefined ? {} : { styleId }),
      activeStyleId: this.activeDimensionStyleId,
      styles: this.getDimensionStyles(),
    })
  }

  /** Returns detached copies of every CAD layer, in definition order. */
  getLayers(): CadLayer[] {
    this.assertAlive()
    return [...this.layers.values()].map((layer) => layer.clone())
  }

  /** Returns a detached copy of a layer, or `undefined` when it does not exist. */
  getLayer(name: string): CadLayer | undefined {
    this.assertAlive()
    const key = readNonEmptyString(name, 'Layer name')
    return this.layers.get(key)?.clone()
  }

  /** Adds a new CAD layer. Layer `'0'` always exists and cannot be duplicated. */
  addLayer(layer: CadLayerData): CadLayer {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('addLayer', () => this.addLayer(layer))
    const created =
      layer instanceof CadLayer ? layer.clone() : new CadLayer(layer)
    if (this.layers.has(created.name)) {
      throw new RangeError(`CAD layer "${created.name}" already exists`)
    }
    if ([...this.layers.values()].some((layer) => layer.id === created.id)) {
      throw new RangeError(`CAD layer id "${created.id}" already exists`)
    }
    this.layers.set(created.name, created)
    this.emit('layersChange', {
      type: 'layersChange',
      action: 'add',
      layer: created.clone(),
      previousLayer: null,
      layers: this.getLayers(),
    })
    return created.clone()
  }

  /**
   * Atomically updates a layer's name, color, visibility, or lock state.
   * Renaming moves active entities, block definitions and references, and the
   * clipboard snapshot to the new layer name. Layer `'0'` cannot be renamed.
   * Entities on a newly hidden or locked layer leave the selection and hover
   * state.
   */
  updateLayer(name: string, update: CadLayerUpdate): CadLayer {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('updateLayer', () =>
        this.updateLayer(name, update),
      )
    const key = readNonEmptyString(name, 'Layer name')
    const current = this.layers.get(key)
    if (current === undefined) {
      throw new RangeError(`Unknown CAD layer "${key}"`)
    }
    if (!isRecord(update)) {
      throw new TypeError('Layer update must be an object')
    }
    const previousLayer = current.clone()
    const candidate = current.clone(update as CadLayerUpdate)
    const renaming = candidate.name !== key
    if (renaming) {
      if (key === '0') {
        throw new RangeError('Cannot rename the default CAD layer "0"')
      }
      if (this.layers.has(candidate.name)) {
        throw new RangeError(`CAD layer "${candidate.name}" already exists`)
      }
    }
    this.finishGestureForRender()
    if (renaming) {
      const nextLayers = new Map<string, CadLayer>()
      for (const [layerName, layer] of this.layers) {
        nextLayers.set(
          layerName === key ? candidate.name : layerName,
          layerName === key ? candidate : layer,
        )
      }
      this.layers = nextLayers
      for (const entity of this.entities) {
        if (entity.layer === key) entity.layer = candidate.name
      }
      for (const definition of this.blockDefinitions.values()) {
        for (const entity of definition.entities) {
          if (entity.layer === key) entity.layer = candidate.name
        }
      }
      for (const instance of this.blockReferences.values()) {
        if (instance.layer === key) instance.layer = candidate.name
      }
      if (this.clipboard !== null) {
        for (const entity of this.clipboard.entities) {
          if (entity.layer === key) entity.layer = candidate.name
        }
        for (const instance of this.clipboard.instances) {
          if (instance.layer === key) instance.layer = candidate.name
        }
      }
    } else {
      this.layers.set(key, candidate)
    }
    this.reconcileAfterLayerUpdate()
    this.emit('layersChange', {
      type: 'layersChange',
      action: 'update',
      layer: candidate.clone(),
      previousLayer,
      layers: this.getLayers(),
    })
    return candidate.clone()
  }

  /** Atomically renames a layer and every active entity or reference using it. */
  renameLayer(name: string, newName: string): CadLayer {
    this.assertAlive()
    if (typeof newName !== 'string') {
      throw new TypeError('Layer name must be a non-empty string')
    }
    if (newName.trim() === '') {
      throw new RangeError('Layer name must be a non-empty string')
    }
    return this.updateLayer(name, { name: newName })
  }

  /** Removes an unused, non-default layer. */
  removeLayer(name: string): void {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('removeLayer', () => this.removeLayer(name))
    const key = readNonEmptyString(name, 'Layer name')
    if (key === '0') {
      throw new RangeError('Cannot remove the default CAD layer "0"')
    }
    if (!this.layers.has(key)) {
      throw new RangeError(`Unknown CAD layer "${key}"`)
    }
    if (this.entities.some((entity) => entity.layer === key)) {
      throw new RangeError(
        `Cannot remove CAD layer "${key}" while entities use it`,
      )
    }
    for (const definition of this.blockDefinitions.values()) {
      if (definition.entities.some((entity) => (entity.layer ?? '0') === key)) {
        throw new RangeError(
          `Cannot remove CAD layer "${key}" while a block definition uses it`,
        )
      }
    }
    const previousLayer = this.layers.get(key)?.clone()
    this.layers.delete(key)
    this.emit('layersChange', {
      type: 'layersChange',
      action: 'remove',
      layer: previousLayer as CadLayer,
      previousLayer: null,
      layers: this.getLayers(),
    })
  }

  /** Restores the constructor's preferences without replacing the drawing. */
  resetSettings(): void {
    this.assertAlive()
    const defaults = this.settingsDefaults
    this.setInteractionOptions(defaults.interaction)
    this.setSelectionMode(defaults.selectionMode)
    this.setDraftingOptions(defaults.drafting)
    this.setBackground(defaults.background)
    this.setAutoInvertColor(defaults.autoInvertColor)
    this.setDefaultStyle(defaults.defaultStyle)
    this.setStateStyles(defaults.stateStyles)
    this.setLineWeightSettings(defaults.lineWeightSettings)
    const workbench = this.workbench
    if (workbench) {
      workbench.setLocale(defaults.locale)
      workbench.setTheme(defaults.theme)
      for (const module of cadWorkbenchModules) {
        workbench.setModuleVisible(module, defaults.moduleVisibility[module])
      }
      workbench.resetInspectorLayout()
      this.workbenchMount?.resetInspectorPreferences()
    }
    this.persistence?.reset()
  }

  /** Replaces default styling and re-renders the current entities. */
  setDefaultStyle(style: Partial<CadStyle>): void {
    this.assertAlive()
    const previousDefaultStyle = { ...this.defaultStyle }
    const next = validateDefaultStyle(style)
    this.defaultStyle = next
    this.renderEntities()
    this.persistence?.update({ defaultStyle: this.defaultStyle })
    this.emit('styleChange', {
      type: 'styleChange',
      defaultStyle: { ...this.defaultStyle },
      stateStyles: cloneStateStyles(this.stateStyles),
      previousDefaultStyle,
      previousStateStyles: cloneStateStyles(this.stateStyles),
    })
  }

  getDefaultStyle(): Partial<CadStyle> {
    this.assertAlive()
    return { ...this.defaultStyle }
  }

  /** Returns a copy of the screen lineweight settings. */
  getLineWeightSettings(): CadLineWeightSettings {
    this.assertAlive()
    return { ...this.lineWeightSettings }
  }

  /** Updates lineweight display without modifying drawing data. */
  setLineWeightSettings(update: Partial<CadLineWeightSettings>): void {
    this.assertAlive()
    const previous = this.lineWeightSettings
    const next = readLineWeightSettings(update, previous)
    if (
      previous.visible === next.visible &&
      previous.scale === next.scale &&
      previous.defaultLayerWeight === next.defaultLayerWeight
    )
      return
    this.lineWeightSettings = next
    try {
      this.renderEntities()
    } catch (error) {
      this.lineWeightSettings = previous
      throw error
    }
    this.persistence?.update({ lineWeightSettings: next })
  }

  /** Replaces the canvas-level hover, selected, and dragging styles. */
  setStateStyles(styles: CadStateStyles): void {
    this.assertAlive()
    const previousStateStyles = cloneStateStyles(this.stateStyles)
    this.stateStyles = validateStateStyles(styles)
    this.renderEntities()
    this.persistence?.update({ stateStyles: this.stateStyles })
    this.emit('styleChange', {
      type: 'styleChange',
      defaultStyle: { ...this.defaultStyle },
      stateStyles: cloneStateStyles(this.stateStyles),
      previousDefaultStyle: { ...this.defaultStyle },
      previousStateStyles,
    })
  }

  getStateStyles(): CadStateStyles {
    this.assertAlive()
    return cloneStateStyles(this.stateStyles)
  }

  /** Returns the active custom entity renderer, or `undefined` when none is set. */
  getEntityRenderer(): CadEntityRenderer | undefined {
    this.assertAlive()
    return this.entityRenderer
  }

  /**
   * Replaces the custom entity renderer and re-renders current entities.
   * Pass `undefined` to restore the built-in renderer.
   */
  setEntityRenderer(entityRenderer?: CadEntityRenderer): void {
    this.assertAlive()
    const next = validateEntityRenderer(entityRenderer)
    if (next === this.entityRenderer) return
    const previous = this.entityRenderer
    this.entityRenderer = next
    try {
      this.renderEntities()
    } catch (error) {
      this.entityRenderer = previous
      throw error
    }
  }

  /** Changes the drawing background without replacing the document or viewport. */
  setBackground(background: string): void {
    this.assertAlive()
    if (typeof background !== 'string' || background.trim() === '') {
      throw new TypeError('CadCanvas background must be a non-empty string')
    }
    const rgb = parseCssColor(background)
    const previousReference = this.autoInvertReferenceRgb
    this.backgroundRgb = rgb
    this.autoInvertReferenceRgb = validateAutoInvertColor(
      this.autoInvertColor,
      rgb,
    ).referenceRgb
    this.host.style.backgroundColor = background
    this.leafer.fill = background
    if (!sameRgbColor(previousReference, this.autoInvertReferenceRgb)) {
      this.renderEntities()
    }
    this.persistence?.update({ background })
  }

  /** Returns the active boolean or detailed automatic color-inversion setting. */
  getAutoInvertColor(): CadAutoInvertColor {
    this.assertAlive()
    return typeof this.autoInvertColor === 'boolean'
      ? this.autoInvertColor
      : { ...this.autoInvertColor }
  }

  /**
   * Enables/disables automatic contrast color flipping, or changes its
   * reference color and threshold.
   */
  setAutoInvertColor(value: CadAutoInvertColor): void {
    this.assertAlive()
    const next = validateAutoInvertColor(value, this.backgroundRgb)
    if (
      sameAutoInvertColor(this.autoInvertColor, next.option) &&
      sameRgbColor(this.autoInvertReferenceRgb, next.referenceRgb) &&
      this.autoInvertThreshold === next.threshold
    ) {
      return
    }
    this.autoInvertColor = next.option
    this.autoInvertReferenceRgb = next.referenceRgb
    this.autoInvertThreshold = next.threshold
    this.renderEntities()
    this.persistence?.update({ autoInvertColor: next.option })
  }

  /** Returns the active pointer interaction switches. */
  getInteractionOptions(): Required<CadInteractionOptions> {
    this.assertAlive()
    return { ...this.interaction }
  }

  /**
   * Updates pointer interaction switches at runtime. An in-progress entity
   * drag or marquee is canceled before the new options take effect.
   */
  setInteractionOptions(options: Partial<CadInteractionOptions>): void {
    this.assertAlive()
    if (!isRecord(options)) {
      throw new TypeError('CadCanvas interaction options must be an object')
    }
    const previousOptions = this.getInteractionOptions()
    this.finishGestureForRender()
    const hadSelectionMode =
      this.interaction.click || this.interaction.boxSelect
    this.interaction = validateInteractionOptions({
      ...this.interaction,
      ...options,
    })
    if (!this.interaction.zoom) this.resetMiddleClick()
    this.applyViewportInteractionOptions()
    this.pointerInteraction = undefined
    this.pointerEntityId = null
    const selectionModeEnded =
      hadSelectionMode && !this.interaction.click && !this.interaction.boxSelect
    let hoverChanged = false
    if (!this.interaction.hover && this.hoveredId !== null) {
      this.hoveredId = null
      this.hoveredIds = new Set()
      hoverChanged = true
    }
    if (selectionModeEnded && this.selection.size > 0) {
      // Without click or box selection there is no pointer path back to an empty selection.
      this.clearSelection()
    } else if (hoverChanged) {
      this.renderEntities()
    } else {
      this.renderOverlay()
    }
    this.refreshCursor()
    this.persistence?.update({ interaction: this.interaction })
    this.emit('interactionChange', {
      type: 'interactionChange',
      options: this.getInteractionOptions(),
      previousOptions,
    })
  }

  getObjectSnapEnabled(): boolean {
    this.assertAlive()
    return this.objectSnapEnabled
  }

  /** Returns the pointer selection mode. */
  getSelectionMode(): CadSelectionMode {
    this.assertAlive()
    return this.selectionMode
  }

  /**
   * Switches between single and multiple pointer selection. The current
   * selection is kept; only later picks behave differently. Emits
   * `selectionModeChange` when the value actually changes.
   */
  setSelectionMode(mode: CadSelectionMode): void {
    this.assertAlive()
    const next = validateSelectionMode(mode)
    if (next === this.selectionMode) return
    const previousSelectionMode = this.selectionMode
    this.selectionMode = next
    this.persistence?.update({ selectionMode: next })
    this.emit('selectionModeChange', {
      type: 'selectionModeChange',
      selectionMode: next,
      previousSelectionMode,
    })
  }

  setObjectSnapEnabled(enabled: boolean): void {
    this.setDraftingModes(enabled, this.orthoEnabled, null)
  }

  /** Returns the persistent setting, excluding the temporary Shift override. */
  getOrthoEnabled(): boolean {
    this.assertAlive()
    return this.orthoEnabled
  }

  setOrthoEnabled(enabled: boolean): void {
    this.setDraftingModes(this.objectSnapEnabled, enabled, null)
  }

  private setDraftingModes(
    objectSnapEnabled: boolean,
    orthoEnabled: boolean,
    originalEvent: KeyboardEvent | null,
  ): void {
    this.assertAlive()
    if (
      typeof objectSnapEnabled !== 'boolean' ||
      typeof orthoEnabled !== 'boolean'
    ) {
      throw new TypeError('CadCanvas drafting modes must be boolean')
    }
    if (
      this.objectSnapEnabled === objectSnapEnabled &&
      this.orthoEnabled === orthoEnabled
    )
      return
    this.objectSnapEnabled = objectSnapEnabled
    this.orthoEnabled = orthoEnabled
    this.refreshGripDrag(originalEvent)
    this.persistence?.update({ drafting: this.getDraftingOptions() })
    this.emit('draftingChange', {
      type: 'draftingChange',
      objectSnapEnabled,
      orthoEnabled,
      originalEvent,
    })
  }

  /** Returns the current object-snap and persistent-ortho state. */
  getDraftingOptions(): CadDraftingOptions {
    this.assertAlive()
    return {
      objectSnapEnabled: this.objectSnapEnabled,
      orthoEnabled: this.orthoEnabled,
    }
  }

  /** Updates drafting state; omitted fields keep their current value. */
  setDraftingOptions(options: CadDraftingOptions): void {
    this.assertAlive()
    if (!isRecord(options)) {
      throw new TypeError('CadCanvas drafting options must be an object')
    }
    const objectSnapEnabled =
      typeof options.objectSnapEnabled === 'boolean'
        ? options.objectSnapEnabled
        : this.objectSnapEnabled
    const orthoEnabled =
      typeof options.orthoEnabled === 'boolean'
        ? options.orthoEnabled
        : this.orthoEnabled
    this.setDraftingModes(objectSnapEnabled, orthoEnabled, null)
  }

  /** Returns every group in entity-list order as a detached definition. */
  getGroups(): CadGroupInput[] {
    this.assertAlive()
    const groups = new Map<string, string[]>()
    for (const entity of this.entities) {
      if (entity.groupId === undefined) continue
      const members = groups.get(entity.groupId) ?? []
      members.push(entity.id)
      groups.set(entity.groupId, members)
    }
    return [...groups].map(([id, entityIds]) => ({ id, entityIds }))
  }

  /**
   * Groups at least two ungrouped entities. The new group id is returned; if
   * `options.id` is omitted, `group-1`, `group-2`, ... is generated.
   */
  group(entityIds: readonly string[], options: CadGroupOptions = {}): string {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('group', () => this.group(entityIds, options))
    if (!Array.isArray(entityIds)) {
      throw new TypeError('Group entityIds must be an array')
    }
    if (!isRecord(options)) {
      throw new TypeError('Group options must be an object')
    }
    const uniqueIds = new Set<string>()
    for (const id of entityIds) {
      const entityId = readNonEmptyString(id, 'Group entity id')
      const entity = this.getEntityById(entityId)
      if (entity === undefined) {
        throw new RangeError(`Unknown CAD entity id "${entityId}"`)
      }
      if (entity.groupId !== undefined) {
        throw new RangeError(
          `Entity "${entityId}" already belongs to group "${entity.groupId}"`,
        )
      }
      if (entity.blockInstanceId !== undefined) {
        throw new RangeError(
          `Entity "${entityId}" belongs to block instance "${entity.blockInstanceId}" and cannot be grouped`,
        )
      }
      uniqueIds.add(entityId)
    }
    if (uniqueIds.size < 2) {
      throw new RangeError('A group requires at least two distinct entities')
    }

    const usedIds = new Set<string>()
    for (const entity of this.entities) {
      if (entity.groupId !== undefined) usedIds.add(entity.groupId)
    }
    let id: string
    if (options.id !== undefined) {
      id = readNonEmptyString(options.id, 'Group id')
      if (usedIds.has(id))
        throw new RangeError(`Group id "${id}" already exists`)
    } else {
      do {
        id = `group-${this.nextGroupNumber}`
        this.nextGroupNumber += 1
      } while (usedIds.has(id))
    }
    for (const entity of this.entities) {
      if (uniqueIds.has(entity.id)) entity.groupId = id
    }
    this.syncUnitsAfterOrganizationChange()
    this.emitEntitiesChange({ updatedIds: [...uniqueIds] })
    return id
  }

  /** Dissolves a group without changing entity geometry. Returns its member ids. */
  ungroup(groupId: string): string[] {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('ungroup', () => this.ungroup(groupId))
    const id = readNonEmptyString(groupId, 'Group id')
    const members = this.entities.filter((entity) => entity.groupId === id)
    if (members.length === 0) throw new RangeError(`Unknown CAD group "${id}"`)
    for (const entity of members) entity.groupId = undefined
    this.syncUnitsAfterOrganizationChange()
    this.emitEntitiesChange({
      updatedIds: members.map((entity) => entity.id),
    })
    return members.map((entity) => entity.id)
  }

  /** Returns detached copies of all named block definitions. */
  getBlocks(): CadBlockDefinition[] {
    this.assertAlive()
    return [...this.blockDefinitions.values()].map(cloneBlockDefinition)
  }

  /** Returns a detached copy of one block definition, if it exists. */
  getBlock(name: string): CadBlockDefinition | undefined {
    this.assertAlive()
    const definition = this.blockDefinitions.get(name)
    return definition === undefined
      ? undefined
      : cloneBlockDefinition(definition)
  }

  /**
   * Converts entities into a named block definition. The base point becomes
   * the local origin; source entities are left untouched.
   */
  createBlock(
    name: string,
    entityIds: readonly string[],
    basePoint: CadPoint,
  ): CadBlockDefinition {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('createBlock', () =>
        this.createBlock(name, entityIds, basePoint),
      )
    if (!Array.isArray(entityIds)) {
      throw new TypeError('Block entityIds must be an array')
    }
    const definition = createBlockDefinition(
      name,
      this.entities,
      entityIds,
      basePoint,
    )
    if (this.blockDefinitions.has(definition.name)) {
      throw new RangeError(`Block "${definition.name}" already exists`)
    }
    this.blockDefinitions.set(definition.name, definition)
    this.emit('blocksChange', {
      type: 'blocksChange',
      action: 'create',
      name: definition.name,
      block: cloneBlockDefinition(definition),
      instance: null,
      affectedIds: [],
    })
    return cloneBlockDefinition(definition)
  }

  /** Removes an unused block definition. Existing instances must be exploded first. */
  removeBlock(name: string): void {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('removeBlock', () => this.removeBlock(name))
    const key = readNonEmptyString(name, 'Block name')
    if (!this.blockDefinitions.has(key)) {
      throw new RangeError(`Unknown block definition "${key}"`)
    }
    if (this.entities.some((entity) => entity.blockName === key)) {
      throw new RangeError(`Cannot remove block "${key}" while instances exist`)
    }
    const removed = cloneBlockDefinition(
      this.blockDefinitions.get(key) as CadBlockDefinition,
    )
    this.blockDefinitions.delete(key)
    this.emit('blocksChange', {
      type: 'blocksChange',
      action: 'remove',
      name: removed.name,
      block: removed,
      instance: null,
      affectedIds: [],
    })
  }

  /** Inserts a block instance at `point`. Rotation and scale use that point as pivot. */
  insertBlock(
    blockName: string,
    point: CadPoint,
    options: CadBlockInsertOptions = {},
  ): CadBlockInstance {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('insertBlock', () =>
        this.insertBlock(blockName, point, options),
      )
    const name = readNonEmptyString(blockName, 'Block name')
    const definition = this.blockDefinitions.get(name)
    if (definition === undefined) {
      throw new RangeError(`Unknown block definition "${name}"`)
    }
    if (!isRecord(options)) {
      throw new TypeError('Block insert options must be an object')
    }
    const instanceColor =
      options.color === undefined
        ? CAD_COLOR_BY_LAYER
        : parseCadColor(options.color, 'Block insert color')
    const lineProperties = readBlockLineProperties(options)
    let instanceLayer = '0'
    const insertOptions: CadBlockInsertOptions = {
      ...options,
      color: instanceColor,
    }
    if (options.layer !== undefined) {
      instanceLayer = readNonEmptyString(options.layer, 'Block insert layer')
      insertOptions.layer = instanceLayer
    }
    if (!this.layers.has(instanceLayer)) {
      throw new RangeError(
        `Block insert layer "${instanceLayer}" does not exist`,
      )
    }
    for (const local of definition.entities) {
      const layerName = local.layer ?? '0'
      if (!this.layers.has(layerName)) {
        throw new RangeError(
          `Block "${name}" references unknown CAD layer "${layerName}"`,
        )
      }
    }

    const usedIds = new Set<string>()
    for (const entity of this.entities) {
      if (entity.blockInstanceId !== undefined) {
        usedIds.add(entity.blockInstanceId)
      }
    }
    let instanceId: string
    if (options.instanceId !== undefined) {
      instanceId = readNonEmptyString(options.instanceId, 'Block instance id')
      if (usedIds.has(instanceId)) {
        throw new RangeError(`Block instance "${instanceId}" already exists`)
      }
    } else {
      do {
        instanceId = `block-${this.nextBlockInstanceNumber}`
        this.nextBlockInstanceNumber += 1
      } while (usedIds.has(instanceId))
    }

    const inserted = createBlockInstanceEntities(
      definition,
      instanceId,
      point,
      insertOptions,
      this.dimensionStyles,
    )
    const combined = createCadEntities([
      ...this.entities.map((entity) => entity.toObject()),
      ...inserted.map((entity) => entity.toObject()),
    ])
    bindDimensionStyles(combined, this.dimensionStyles)
    this.finishGestureForRender()
    const previousEntities = this.entities
    this.unbindIdentityListeners(previousEntities)
    this.entities = combined
    this.bindIdentityListeners(combined)
    const instance: CadBlockInstance = {
      id: instanceId,
      blockName: definition.name,
      entityIds: inserted.map((entity) => entity.id),
      layer: instanceLayer,
      color: instanceColor,
      ...lineProperties,
    }
    this.blockReferences.set(instanceId, instance)
    this.syncBlockReferences()
    this.renderEntities()
    const affectedIds = inserted.map((entity) => entity.id)
    this.emitEntitiesChange({ addedIds: affectedIds })
    this.emit('blocksChange', {
      type: 'blocksChange',
      action: 'insert',
      name: definition.name,
      block: cloneBlockDefinition(definition),
      instance: cloneBlockInstance(instance),
      affectedIds: [...affectedIds],
    })
    return cloneBlockInstance(instance)
  }

  /** Returns block instances in first-seen entity order. */
  getBlockInstances(): CadBlockInstance[] {
    this.assertAlive()
    return [...this.blockReferences.values()].map(cloneBlockInstance)
  }

  getBlockInstance(instanceId: string): CadBlockInstance | undefined {
    this.assertAlive()
    return this.getBlockInstances().find(
      (instance) => instance.id === instanceId,
    )
  }

  /**
   * Dissolves a block instance in place. Its entities keep their current
   * geometry and become individually selectable again. Returns their ids.
   */
  explodeBlock(instanceId: string): string[] {
    this.assertAlive()
    if (!this.recordingHistory)
      return this.recordOperation('explodeBlock', () =>
        this.explodeBlock(instanceId),
      )
    const id = readNonEmptyString(instanceId, 'Block instance id')
    const reference = this.blockReferences.get(id)
    const previousInstance =
      reference === undefined ? null : cloneBlockInstance(reference)
    const definition =
      reference === undefined
        ? undefined
        : this.blockDefinitions.get(reference.blockName)
    for (const entity of this.entities) {
      if (entity.blockInstanceId === id)
        this.materializeBlockAppearance(entity, reference)
    }
    const released = explodeBlockEntities(this.entities, id)
    this.syncBlockReferences()
    this.syncUnitsAfterOrganizationChange()
    this.emitEntitiesChange({ updatedIds: released })
    if (previousInstance !== null && definition !== undefined) {
      this.emit('blocksChange', {
        type: 'blocksChange',
        action: 'explode',
        name: definition.name,
        block: cloneBlockDefinition(definition),
        instance: previousInstance,
        affectedIds: [...released],
      })
    }
    return released
  }

  /** Returns selected entity ids in selection order. */
  getSelectedIds(): string[] {
    this.assertAlive()
    return [...this.selection]
  }

  /** Replaces the selection programmatically, without firing a pointer click. */
  setSelectedIds(ids: readonly string[]): void {
    this.assertAlive()
    if (!Array.isArray(ids)) {
      throw new TypeError('CadCanvas selection must be an array of entity ids')
    }
    const seedIds: string[] = []
    for (const id of ids) {
      if (typeof id !== 'string' || id.trim() === '') {
        throw new TypeError('CadCanvas selection ids must be non-empty strings')
      }
      if (!this.entities.some((entity) => entity.id === id)) {
        throw new RangeError(`Unknown CAD entity id "${id}"`)
      }
      seedIds.push(id)
    }
    const next = new Set(this.expandSelectionIdsPreservingOrder(seedIds))
    this.updateSelection(next, null)
  }

  clearSelection(): void {
    this.assertAlive()
    this.updateSelection(new Set(), null)
  }

  /** Returns the live viewport, including pan/zoom changes made by the user. */
  getViewport(): CadViewport {
    this.assertAlive()
    const zoomX = Number(this.viewportLayer.scaleX) || 1
    const offsetX = Number(this.viewportLayer.x) || 0
    const offsetY = Number(this.viewportLayer.y) || 0
    return {
      center: [
        (this.viewportWidth / 2 - offsetX) / zoomX,
        (offsetY - this.viewportHeight / 2) / zoomX,
      ],
      zoom: zoomX,
    }
  }

  setViewport(viewport: CadViewport): void {
    this.assertAlive()
    if (!isRecord(viewport)) {
      throw new TypeError('CadCanvas viewport must be an object')
    }
    this.applyViewport(
      {
        center: readViewportCenter(viewport.center, 'CadCanvas viewport'),
        zoom: normalizeCadZoom(viewport.zoom),
      },
      'set',
    )
  }

  private getVisibleSceneBounds(): CadBounds | null {
    return getSceneBounds(
      this.entities
        .filter((entity) => this.isEntityRendered(entity))
        .map(geometryData),
    )
  }

  /** Fits all visible entities into the canvas, preserving aspect ratio. */
  fitToView(padding = 32): void {
    this.assertAlive()
    const bounds = this.getVisibleSceneBounds()
    if (bounds === null) {
      // Nothing visible to fit: keep the current viewport instead of jumping to the origin.
      return
    }
    const next = fitBoundsToViewport(
      bounds,
      this.viewportWidth,
      this.viewportHeight,
      padding,
    )
    if (next) this.applyViewport(next, 'fit')
  }

  /** Maps a CAD coordinate to CSS pixels relative to the canvas' top-left. */
  cadToScreen(point: CadPoint): { x: number; y: number } {
    this.assertAlive()
    const validated = readViewportCenter(point, 'Point')
    const viewport = this.getViewport()
    return {
      x:
        this.viewportWidth / 2 +
        (validated[0] - viewport.center[0]) * viewport.zoom,
      y:
        this.viewportHeight / 2 -
        (validated[1] - viewport.center[1]) * viewport.zoom,
    }
  }

  /** Maps CSS pixels relative to the canvas' top-left to a CAD coordinate. */
  screenToCad(point: { x: number; y: number }): CadPoint {
    this.assertAlive()
    if (
      !isRecord(point) ||
      typeof point.x !== 'number' ||
      typeof point.y !== 'number' ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    ) {
      throw new TypeError('Screen point must contain finite x and y values')
    }
    const viewport = this.getViewport()
    return [
      viewport.center[0] + (point.x - this.viewportWidth / 2) / viewport.zoom,
      viewport.center[1] - (point.y - this.viewportHeight / 2) / viewport.zoom,
    ]
  }

  /**
   * Captures the current viewport as a new native canvas. Editing overlays and
   * transient interaction styles are omitted; the live scene is left intact.
   */
  toCanvas(options?: CadImageExportOptions): HTMLCanvasElement {
    this.assertAlive()
    return this.captureImage(
      validateImageExportOptions(options, 'CadCanvas toCanvas'),
    )
  }

  /**
   * Captures the current viewport as a base64 image data URL. The default
   * format is PNG; editing overlays and interaction styles are omitted.
   */
  toDataURL(options?: CadImageEncodeOptions): string {
    this.assertAlive()
    return this.encodeImage(
      validateImageEncodeOptions(options, 'CadCanvas toDataURL'),
    ).dataUrl
  }

  /**
   * Captures the current viewport as raw base64 image data without a data URL
   * prefix. The default format is PNG.
   */
  toBase64(options?: CadImageEncodeOptions): string {
    this.assertAlive()
    return this.encodeImage(
      validateImageEncodeOptions(options, 'CadCanvas toBase64'),
    ).base64
  }

  /** Destroys the Leafer instance, removes observers, and removes the host node. */
  destroy(): void {
    if (this.destroyed) return
    try {
      this.emit('destroy', { type: 'destroy' })
    } finally {
      this.destroyed = true
      this.unbindIdentityListeners(this.entities)
      this.abortController.abort()
      if (this.gesture !== null) {
        this.releasePointerCapture(this.gesture)
        this.gesture = null
      }
      this.hoveredId = null
      this.hoveredIds.clear()
      this.pointerInteraction = undefined
      this.pointerEntityId = null
      this.draggingIds.clear()
      this.marqueePreview = null
      this.selection.clear()
      this.clipboard = null
      this.undoHistory.length = 0
      this.redoHistory.length = 0
      this.workbenchMount?.destroy()
      this.eventEmitter.clear()
      this.resizeObserver.disconnect()
      this.leafer.destroy(true)
      this.root.remove()
    }
  }

  private captureImage(
    options: ValidatedImageExportOptions,
  ): HTMLCanvasElement {
    if (this.exporting) {
      throw new Error(
        'CadCanvas image export cannot start while another export is rendering',
      )
    }
    this.exporting = true
    let output: HTMLCanvasElement | null = null
    let failure: unknown
    let failed = false
    try {
      // Rebuild normal entity views without mutating hover, selection, drag,
      // viewport, or document state. renderOverlay clears the overlay layer in
      // this mode, so the snapshot contains only the drawing and background.
      this.renderEntities()
      const fill =
        options.background === undefined
          ? {}
          : { fill: options.background ?? '' }
      const result = this.leafer.syncExport('canvas', {
        screenshot: true,
        pixelRatio: options.pixelRatio,
        ...fill,
      })
      if (result.error !== undefined) {
        throw new Error('CadCanvas image export failed', {
          cause: result.error,
        })
      }
      const data = result.data
      if (
        !isRecord(data) ||
        !('view' in data) ||
        !(data.view instanceof HTMLCanvasElement) ||
        data.view.width <= 0 ||
        data.view.height <= 0
      ) {
        throw new Error('CadCanvas image export did not produce a canvas')
      }
      output = data.view
    } catch (error) {
      failed = true
      failure = error
    }
    this.exporting = false
    try {
      this.renderEntities()
    } catch (error) {
      // Preserve the primary export error. A failed restore is only useful as
      // the primary error when the export itself succeeded.
      if (!failed) throw error
    }
    if (failed) throw failure
    return output!
  }

  private encodeImage(options: ValidatedImageEncodeOptions): {
    dataUrl: string
    base64: string
  } {
    const canvas = this.captureImage(options)
    const dataUrl =
      options.quality === undefined
        ? canvas.toDataURL(options.type)
        : canvas.toDataURL(options.type, options.quality)
    const prefix = `data:${options.type};base64,`
    if (!dataUrl.startsWith(prefix) || dataUrl.length === prefix.length) {
      throw new Error(
        `CadCanvas cannot encode images as ${options.type} in this browser`,
      )
    }
    return { dataUrl, base64: dataUrl.slice(prefix.length) }
  }

  private dispatchEntityEvent(
    type: CadInteractionEventType,
    entity: CadEntity,
    originalEvent: MouseEvent | PointerEvent | KeyboardEvent,
    pointer: ResolvedPointer,
    detail: EntityEventDetail = {},
  ): CadEntityInteractionEvent {
    let defaultPrevented = false
    const mouseEvent = originalEvent as MouseEvent
    const startPoint = detail.startPoint ?? pointer.point
    const delta = detail.delta ?? [0, 0]
    const event = {
      type,
      entity,
      entityId: entity.id,
      point: [pointer.point[0], pointer.point[1]],
      affectedIds: [...(detail.affectedIds ?? [entity.id])],
      grip: detail.grip,
      startPoint: [startPoint[0], startPoint[1]],
      delta: [delta[0], delta[1]],
      screenPoint: { ...pointer.screenPoint },
      button: mouseEvent.button ?? 0,
      buttons: mouseEvent.buttons ?? 0,
      altKey: originalEvent.altKey,
      ctrlKey: originalEvent.ctrlKey,
      metaKey: originalEvent.metaKey,
      shiftKey: originalEvent.shiftKey,
      originalEvent,
      canceled: detail.canceled ?? false,
      get defaultPrevented() {
        return defaultPrevented
      },
      preventDefault() {
        defaultPrevented = true
      },
    } as CadEntityInteractionEvent
    this.emit(type, event)
    return event
  }

  private emitSelectionChange(
    previous: ReadonlySet<string>,
    next: ReadonlySet<string>,
    originalEvent: Event | null,
  ): void {
    const event: CadSelectionChangeEvent = {
      type: 'selectionChange',
      ...selectionDelta(previous, next),
      originalEvent,
    }
    this.emit('selectionChange', event)
  }

  private emitEntitiesChange(
    change: Partial<
      Pick<CadEntitiesChangeEvent, 'addedIds' | 'updatedIds' | 'removedIds'>
    >,
    originalEvent: Event | null = null,
  ): void {
    const event: CadEntitiesChangeEvent = {
      type: 'entitiesChange',
      addedIds: [...(change.addedIds ?? [])],
      updatedIds: [...(change.updatedIds ?? [])],
      removedIds: [...(change.removedIds ?? [])],
      originalEvent,
    }
    this.emit('entitiesChange', event)
  }

  /** Validates organization metadata before a batch of new entities is committed. */
  private validateAddedOrganization(added: readonly CadEntity[]): void {
    const existingGroupIds = new Set<string>()
    for (const entity of this.entities) {
      if (entity.groupId !== undefined) existingGroupIds.add(entity.groupId)
    }
    const groupCounts = new Map<string, number>()
    const newInstances = new Map<string, string>()
    for (const entity of added) {
      const { groupId, blockInstanceId, blockName } = entity
      if (groupId !== undefined && blockInstanceId !== undefined) {
        throw new RangeError(
          `Entity "${entity.id}" cannot belong to both a group and a block instance`,
        )
      }
      if ((blockInstanceId === undefined) !== (blockName === undefined)) {
        throw new RangeError(
          `Entity "${entity.id}" must define both blockInstanceId and blockName, or neither`,
        )
      }
      if (blockInstanceId !== undefined && blockName !== undefined) {
        const existingRef = this.blockReferences.get(blockInstanceId)
        if (existingRef !== undefined) {
          if (existingRef.blockName !== blockName) {
            throw new RangeError(
              `Entity "${entity.id}" blockName "${blockName}" does not match block instance "${blockInstanceId}"`,
            )
          }
        } else {
          if (!this.blockDefinitions.has(blockName)) {
            throw new RangeError(`Unknown CAD block "${blockName}"`)
          }
          const knownName = newInstances.get(blockInstanceId)
          if (knownName !== undefined && knownName !== blockName) {
            throw new RangeError(
              `New block instance "${blockInstanceId}" mixes block definitions "${knownName}" and "${blockName}"`,
            )
          }
          newInstances.set(blockInstanceId, blockName)
        }
      }
      if (groupId !== undefined) {
        groupCounts.set(groupId, (groupCounts.get(groupId) ?? 0) + 1)
      }
    }
    for (const [groupId, count] of groupCounts) {
      if (!existingGroupIds.has(groupId) && count < 2) {
        throw new RangeError(
          `New group "${groupId}" requires at least two entities`,
        )
      }
    }
  }

  private bindIdentityListeners(entities: readonly CadEntity[]): void {
    for (const entity of entities) {
      entity._setIdentityListener((changed, previousId, nextId) => {
        if (this.destroyed || !this.entities.includes(changed)) return
        this.handleEntityIdReset(previousId, nextId)
      })
    }
  }

  private unbindIdentityListeners(entities: readonly CadEntity[]): void {
    for (const entity of entities) entity._setIdentityListener(undefined)
  }

  private handleEntityIdReset(previousId: string, nextId: string): void {
    const previousSelection = new Set(this.selection)
    const replaceInSet = (set: Set<string>): boolean => {
      if (!set.has(previousId)) return false
      const ids = [...set].map((id) => (id === previousId ? nextId : id))
      set.clear()
      for (const id of ids) set.add(id)
      return true
    }
    const selectionChanged = replaceInSet(this.selection)
    const hoveredIdsChanged = replaceInSet(this.hoveredIds)
    const hoveredChanged = this.hoveredId === previousId
    if (hoveredChanged) this.hoveredId = nextId
    const draggingChanged = replaceInSet(this.draggingIds)

    if (this.gesture?.kind === 'entity') {
      const gesture = this.gesture
      if (gesture.entityId === previousId) gesture.entityId = nextId
      gesture.affectedIds = gesture.affectedIds.map((id) =>
        id === previousId ? nextId : id,
      )
    }
    if (this.resettingIds) return

    // Derive block membership from the live entities with their new ids.
    this.syncBlockReferences()
    this.refreshCursor()
    if (
      selectionChanged ||
      hoveredIdsChanged ||
      hoveredChanged ||
      draggingChanged
    ) {
      this.renderEntities()
    }
    if (selectionChanged) {
      this.emitSelectionChange(previousSelection, this.selection, null)
    }
  }

  private updateSelection(
    next: ReadonlySet<string>,
    originalEvent: Event | null,
  ): boolean {
    const previous = this.selection
    if (
      previous.size === next.size &&
      [...previous].every((id) => next.has(id))
    ) {
      return false
    }
    this.selection = new Set(next)
    this.renderEntities()
    this.emitSelectionChange(previous, this.selection, originalEvent)
    return true
  }

  private getDefaultLayer(): CadLayer {
    const layer = this.layers.get('0')
    if (layer === undefined) {
      throw new Error('Default CAD layer "0" is missing')
    }
    return layer
  }

  private getEntityLayer(entity: CadEntity): CadLayer {
    return this.layers.get(entity.layer) ?? this.getDefaultLayer()
  }

  private isEntityRendered(entity: CadEntity): boolean {
    return entity.visible !== false && this.getEntityLayer(entity).visible
  }

  private isEntityInteractive(entity: CadEntity): boolean {
    return (
      isEntityInteractionEnabled(entity.interaction) &&
      !this.getEntityLayer(entity).locked
    )
  }

  private canEntityHover(entity: CadEntity): boolean {
    return (
      this.isEntityRendered(entity) &&
      this.isEntityInteractive(entity) &&
      resolveEntityInteraction(this.interaction, entity.interaction).hover
    )
  }

  private resolveEntityColor(entity: CadEntity): CadRgbColor | undefined {
    if (entity.color === undefined) return undefined
    const layerColor = this.getEntityLayer(entity).color
    const reference =
      entity.blockInstanceId === undefined
        ? undefined
        : this.blockReferences.get(entity.blockInstanceId)
    const blockColor =
      reference === undefined
        ? undefined
        : resolveCadColor(reference.color, {
            layerColor: (
              this.layers.get(reference.layer) ?? this.getDefaultLayer()
            ).color,
          })
    return resolveCadColor(entity.color, {
      layerColor,
      ...(blockColor === undefined ? {} : { blockColor }),
    })
  }

  private materializeReferenceColor(
    color: CadColor,
    layerName = '0',
  ): CadColor {
    if (typeof color !== 'number') return color
    if (color === CAD_COLOR_BY_LAYER) {
      return (this.layers.get(layerName) ?? this.getDefaultLayer()).color
    }
    if (color === CAD_COLOR_BY_BLOCK) return CAD_DEFAULT_ACI_COLOR
    return color
  }

  private materializeBlockAppearance(
    entity: CadEntity,
    reference: CadBlockInstance | undefined,
  ): void {
    if (reference === undefined) return
    if (entity.color === CAD_COLOR_BY_BLOCK) {
      entity.color = this.materializeReferenceColor(
        reference.color,
        reference.layer,
      )
    }
    const layer = this.getEntityLayer(entity)
    const { lineType, lineWeight } = this.resolveEntityLineProperties(entity)
    if (
      entity.lineType === 'ByBlock' ||
      ((entity.lineType === undefined || entity.lineType === 'ByLayer') &&
        layer.lineType === 'ByBlock')
    ) {
      entity.lineType = lineType
    }
    if (
      entity.lineWeight === 'ByBlock' ||
      ((entity.lineWeight === undefined || entity.lineWeight === 'ByLayer') &&
        layer.lineWeight === 'ByBlock')
    ) {
      entity.lineWeight = lineWeight
    }
  }

  private syncBlockReferences(): void {
    const previous = this.blockReferences
    const next = new Map<string, CadBlockInstance>()
    for (const entity of this.entities) {
      if (
        entity.blockInstanceId === undefined ||
        entity.blockName === undefined
      ) {
        continue
      }
      let instance = next.get(entity.blockInstanceId)
      if (instance === undefined) {
        const old = previous.get(entity.blockInstanceId)
        instance = {
          id: entity.blockInstanceId,
          blockName: entity.blockName,
          entityIds: [],
          layer: old?.layer ?? '0',
          color: old?.color ?? CAD_COLOR_BY_LAYER,
          ...readBlockLineProperties(old ?? {}),
        }
        next.set(entity.blockInstanceId, instance)
      }
      instance.entityIds.push(entity.id)
    }
    this.blockReferences = next
  }

  private reconcileAfterLayerUpdate(): void {
    const nextSelection = new Set(
      [...this.selection].filter((id) => {
        const entity = this.getEntityById(id)
        return (
          entity !== undefined &&
          this.isEntityRendered(entity) &&
          this.isEntityInteractive(entity)
        )
      }),
    )
    if (this.hoveredId !== null) {
      const hovered = this.getEntityById(this.hoveredId)
      if (
        hovered === undefined ||
        !this.isEntityRendered(hovered) ||
        !this.canEntityHover(hovered)
      ) {
        this.hoveredId = null
        this.hoveredIds = new Set()
      } else {
        this.hoveredIds = new Set(this.getUnitIds(hovered))
      }
    }
    this.refreshCursor()
    const changed = this.updateSelection(nextSelection, null)
    if (!changed) this.renderEntities()
  }

  private resolveEntityLineProperties(entity: CadEntity) {
    const layer = this.getEntityLayer(entity)
    const reference =
      entity.blockInstanceId === undefined
        ? undefined
        : this.blockReferences.get(entity.blockInstanceId)
    const referenceLayer =
      reference === undefined
        ? undefined
        : (this.layers.get(reference.layer) ?? this.getDefaultLayer())
    const defaultWeight = this.lineWeightSettings.defaultLayerWeight
    return {
      lineType: resolveLineProperty(
        entity.lineType,
        layer.lineType,
        resolveLineProperty(
          reference?.lineType,
          referenceLayer?.lineType,
          undefined,
          'Continuous',
        ),
        'Continuous',
      ),
      lineWeight: resolveLineProperty(
        entity.lineWeight,
        layer.lineWeight,
        resolveLineProperty(
          reference?.lineWeight,
          referenceLayer?.lineWeight,
          undefined,
          defaultWeight,
        ),
        defaultWeight,
      ),
    }
  }

  private resolveEffectiveStyle(entity: CadEntity): CadResolvedStyle {
    const base = this.resolveEntityBaseStyle(entity)
    const { lineType, lineWeight } = this.resolveEntityLineProperties(entity)
    const style = resolveCadStyle([
      base,
      this.lineWeightSettings.visible
        ? {
            strokeWidth:
              lineWeight === 0
                ? 1
                : lineWeight * (96 / 25.4) * this.lineWeightSettings.scale,
          }
        : undefined,
      ...this.getEntityStateStyleLayers(entity),
    ])
    // Drag highlights (including the color shorthand) must not fill an
    // outline-only polyline, even when hover or selection colors are active.
    if (
      entity instanceof CadPolyline &&
      entity.closed &&
      !this.exporting &&
      this.draggingIds.has(entity.id) &&
      !isFillVisible(base)
    ) {
      style.fill = 'none'
    }
    if (lineType in lineDashes) {
      style.dashPattern =
        lineDashes[lineType as keyof typeof lineDashes].slice()
    }
    if (
      this.autoInvertColor === false ||
      this.autoInvertReferenceRgb === undefined
    ) {
      return style
    }
    const referenceRgb = this.autoInvertReferenceRgb
    const threshold = this.autoInvertThreshold
    return {
      ...style,
      stroke: adjustCssColorForBackground(
        style.stroke,
        referenceRgb,
        threshold,
      ),
      fill:
        style.fill === undefined
          ? undefined
          : adjustCssColorForBackground(style.fill, referenceRgb, threshold),
    }
  }

  private resolveEntityBaseStyle(entity: CadEntity): CadResolvedStyle {
    const base = resolveCadStyle([this.defaultStyle, entity.style])
    const cadColor = this.resolveEntityColor(entity)
    if (cadColor !== undefined && entity.style?.stroke === undefined) {
      base.stroke = rgbToHex(cadColor)
    }
    return base
  }

  private getEntityStateStyleLayers(
    entity: CadEntity,
  ): Array<CadStyle | undefined> {
    if (this.exporting) return []
    const hovered = this.hoveredIds.has(entity.id)
    const selected = this.selection.has(entity.id)
    const dragging = this.draggingIds.has(entity.id)
    return [
      hovered ? this.stateStyles.hover : undefined,
      hovered ? entity.hoverStyle : undefined,
      selected ? this.stateStyles.selected : undefined,
      selected ? entity.selectedStyle : undefined,
      dragging ? this.stateStyles.dragging : undefined,
      dragging ? entity.draggingStyle : undefined,
    ]
  }

  private renderEntities(): void {
    const views = new Map<string, CadEntityView>()
    const customEntityIds = new Set<string>()
    const customHitTargets: CadCustomHitTarget[] = []
    const nodesToRender: UI[] = []
    const renderer = this.entityRenderer

    for (const entity of this.entities) {
      if (!this.isEntityRendered(entity)) continue

      const view = this.createDefaultEntityView(entity)
      // Keep the built-in view as the geometry reference for bounds and
      // hit-testing even when custom artwork replaces it on screen.
      views.set(entity.id, view)

      if (renderer === undefined) {
        nodesToRender.push(view as unknown as UI)
        continue
      }

      const result = this.readEntityRenderResult(
        renderer({
          entity,
          defaultView: view as unknown as IUI,
          style: this.resolveEffectiveStyle(entity),
          canvas: this,
        }),
        entity,
      )
      if (result === null) {
        nodesToRender.push(view as unknown as UI)
        continue
      }

      customEntityIds.add(entity.id)
      for (const entry of result) {
        entry.node.set({ hittable: false })
        if (entry.interaction !== undefined) {
          customHitTargets.push({
            entityId: entity.id,
            node: entry.node,
            interaction: cloneInteractionConfig(entry.interaction),
          })
        }
      }
      if (result.length === 1) {
        nodesToRender.push(result[0].node)
      } else if (result.length > 1) {
        const group = new Group({ name: entity.id, hittable: false })
        for (const entry of result) group.add(entry.node)
        nodesToRender.push(group)
      }
    }

    // Commit only after every renderer has succeeded. A throwing renderer or
    // an invalid return value leaves the current scene untouched.
    this.worldLayer.clear()
    this.entityViews.clear()
    this.customEntityIds.clear()
    this.customHitTargets.length = 0
    for (const [id, view] of views) this.entityViews.set(id, view)
    for (const id of customEntityIds) this.customEntityIds.add(id)
    this.customHitTargets.push(...customHitTargets)
    for (const node of nodesToRender) this.worldLayer.add(node)
    this.renderOverlay()
  }

  private createDefaultEntityView(entity: CadEntity): CadEntityView {
    const style = this.resolveEffectiveStyle(entity)
    if (entity instanceof CadDimension) {
      const view = entity.element.clone() as unknown as Group
      view.updateLayout()
      view.set({ name: entity.id, hittable: false })
      for (const child of view.children) {
        const childName = child.name ?? ''
        const isArrow = childName.startsWith('arrow-')
        child.set(
          childName === 'dimension-text'
            ? {
                opacity: style.opacity,
                hittable: false,
                stroke: undefined,
                fill: style.fill ?? style.stroke,
              }
            : {
                opacity: style.opacity,
                hittable: false,
                stroke: style.stroke,
                strokeWidth: style.strokeWidth,
                ...(!isArrow && style.dashPattern !== undefined
                  ? { dashPattern: style.dashPattern }
                  : {}),
                strokeScaleFixed: true,
                strokeAlign: 'center',
                strokeCap: strokeCapFor(style.lineCap),
                strokeJoin: style.lineJoin,
                ...(isArrow && child instanceof Line && child.closed
                  ? { fill: style.fill ?? style.stroke }
                  : {}),
              },
        )
      }
      return view as unknown as CadEntityView
    }

    const fillable =
      entity.type === 'circle' ||
      entity.type === 'ellipse' ||
      (entity instanceof CadPolyline && entity.closed) ||
      (entity instanceof CadSpline && entity.closed)
    // `none` is a CAD no-fill override, not a canvas fillStyle value.
    const fill =
      fillable && style.fill !== undefined
        ? {
            fill:
              style.fill.trim().toLowerCase() === 'none'
                ? undefined
                : style.fill,
          }
        : {}
    // A native Leafer clone keeps the entity's element separate from its view.
    const view = entity.element.clone() as unknown as CadEntityView
    view.updateLayout()
    const commonStyle = {
      name: entity.id,
      opacity: style.opacity,
      hittable: false,
    }
    view.set(
      entity.type === 'mtext'
        ? {
            ...commonStyle,
            stroke: undefined,
            fill: style.fill ?? style.stroke,
          }
        : {
            ...commonStyle,
            stroke: style.stroke,
            strokeWidth: style.strokeWidth,
            ...(style.dashPattern === undefined
              ? {}
              : { dashPattern: style.dashPattern }),
            strokeScaleFixed: true,
            strokeAlign: 'center',
            strokeCap: strokeCapFor(style.lineCap),
            strokeJoin: style.lineJoin,
            ...fill,
          },
    )
    return view
  }

  private readEntityRenderResult(
    result: CadEntityRenderResult | unknown,
    entity: CadEntity,
  ): readonly CadRenderEntry[] | null {
    if (result === undefined || result === null) return null
    if (result instanceof UI) return [{ node: result }]
    if (!Array.isArray(result)) {
      throw this.invalidEntityRenderResult(entity)
    }
    return result.map((entry) => this.readEntityRenderEntry(entry, entity))
  }

  private invalidEntityRenderResult(entity: CadEntity): TypeError {
    return new TypeError(
      `CadCanvas entityRenderer for entity "${entity.id}" must return a Leafer UI node, an array of nodes, or null/undefined`,
    )
  }

  private readEntityRenderEntry(
    entry: unknown,
    entity: CadEntity,
  ): CadRenderEntry {
    if (entry instanceof UI) return { node: entry }
    if (!isRecord(entry) || (!('node' in entry) && !('interaction' in entry))) {
      throw this.invalidEntityRenderResult(entity)
    }
    for (const key of Object.keys(entry)) {
      if (key !== 'node' && key !== 'interaction') {
        throw new TypeError(
          `CadCanvas entityRenderer for entity "${entity.id}" render part has an unsupported option "${key}"`,
        )
      }
    }
    if (!(entry.node instanceof UI)) {
      throw new TypeError(
        `CadCanvas entityRenderer for entity "${entity.id}" render part "node" must be a Leafer UI node`,
      )
    }
    if (entry.interaction === undefined) return { node: entry.node }
    const value: unknown = entry.interaction
    if (typeof value === 'boolean') {
      return { node: entry.node, interaction: value }
    }
    const subject = `CadCanvas entityRenderer for entity "${entity.id}" render part interaction`
    const interaction = readInteractionObject(
      value,
      (reason) => {
        throw new TypeError(`${subject}: ${reason}`)
      },
      (key, reason) => {
        throw new TypeError(`${subject}.${key}: ${reason}`)
      },
    )
    return { node: entry.node, interaction }
  }

  private getEntityById(id: string): CadEntity | undefined {
    return this.entities.find((entity) => entity.id === id)
  }

  private expandSelectionIdsPreservingOrder(
    seedIds: readonly string[],
  ): string[] {
    const result: string[] = []
    const included = new Set<string>()
    for (const seed of seedIds) {
      if (included.has(seed)) continue
      for (const id of expandSelectionUnitIds(this.entities, [seed])) {
        if (included.has(id)) continue
        included.add(id)
        result.push(id)
      }
    }
    return result
  }

  private getUnitIds(entity: CadEntity): string[] {
    return expandSelectionUnitIds(this.entities, [entity.id])
  }

  private canDragEntity(
    entity: CadEntity,
    interaction = resolveEntityInteraction(
      this.interaction,
      entity.interaction,
    ),
  ): boolean {
    if (
      !this.interaction.drag ||
      !interaction.drag ||
      !this.isEntityRendered(entity) ||
      !this.isEntityInteractive(entity)
    ) {
      return false
    }
    if (entity.groupId === undefined && entity.blockInstanceId === undefined)
      return true
    return this.getUnitIds(entity).every((id) => {
      const member = this.getEntityById(id)
      return (
        member !== undefined &&
        this.isEntityRendered(member) &&
        this.isEntityInteractive(member) &&
        (member.id === entity.id
          ? interaction.drag
          : resolveEntityInteraction(this.interaction, member.interaction).drag)
      )
    })
  }

  private *selectedGrips(): IterableIterator<
    EntityGrip & { interaction: ResolvedCadInteraction }
  > {
    if (!this.interaction.drag || this.selection.size === 0) return
    const emittedUnits = new Set<string>()
    for (let i = this.entities.length - 1; i >= 0; i -= 1) {
      const entity = this.entities[i]
      const id = entity.id
      if (
        !this.selection.has(id) ||
        !this.isEntityRendered(entity) ||
        !this.isEntityInteractive(entity)
      )
        continue
      // Group and block members expose a single whole-unit move grip at the
      // merged bounding-box center; do not emit it more than once per unit.
      const unitKey =
        entity.groupId !== undefined
          ? `group:${entity.groupId}`
          : entity.blockInstanceId !== undefined
            ? `block:${entity.blockInstanceId}`
            : null
      if (unitKey !== null) {
        if (emittedUnits.has(unitKey)) continue
        emittedUnits.add(unitKey)
        const memberIds = this.getUnitIds(entity)
        const members = memberIds
          .map((memberId) => this.getEntityById(memberId))
          .filter((member): member is CadEntity => member !== undefined)
        if (members.some((member) => !this.canDragEntity(member))) continue
        const bounds = getSceneBounds(members.map(geometryData))
        if (bounds === null) continue
        yield {
          point: [
            (bounds.minX + bounds.maxX) / 2,
            (bounds.minY + bounds.maxY) / 2,
          ],
          kind: 'move',
          entity,
          interaction: resolveEntityInteraction(
            this.interaction,
            entity.interaction,
          ),
        }
        continue
      }
      for (const grip of computeEntityGrips(geometryData(entity))) {
        let interaction = resolveEntityInteraction(
          this.interaction,
          entity.interaction,
        )
        for (
          let index = this.customHitTargets.length - 1;
          index >= 0;
          index -= 1
        ) {
          const part = this.customHitTargets[index]
          if (part.entityId !== id) continue
          const policy = resolveTargetInteraction(
            this.interaction,
            entity.interaction,
            part.interaction,
          )
          if (!this.pickNodeWithin(grip.point, part.node, policy.hitTolerance))
            continue
          interaction = policy
          break
        }
        if (this.canDragEntity(entity, interaction))
          yield {
            point: [...grip.point],
            kind: grip.kind,
            entity,
            index: grip.index,
            interaction,
          }
      }
    }
  }

  private findGrip(
    screenPoint: CadScreenPoint,
  ): (EntityGrip & { interaction: ResolvedCadInteraction }) | null {
    let nearest: (EntityGrip & { interaction: ResolvedCadInteraction }) | null =
      null
    let distance = GRIP_RADIUS
    for (const grip of this.selectedGrips()) {
      const center = this.cadToScreen(grip.point)
      const gap = Math.hypot(center.x - screenPoint.x, center.y - screenPoint.y)
      if (gap <= distance && (nearest === null || gap < distance)) {
        nearest = grip
        distance = gap
      }
    }
    return nearest
  }

  /** Active and pending entity gestures keep their pointer-down policy. */
  private canApplyEntityDrag(
    entity: CadEntity,
    gesture: EntityDragGesture,
  ): boolean {
    if (
      !gesture.interaction.drag ||
      !this.selection.has(entity.id) ||
      !this.isEntityRendered(entity) ||
      !this.isEntityInteractive(entity)
    ) {
      return false
    }
    return gesture.affectedIds.every((id) => {
      const member = this.getEntityById(id)
      return (
        member !== undefined &&
        this.isEntityRendered(member) &&
        this.isEntityInteractive(member)
      )
    })
  }

  private syncUnitsAfterOrganizationChange(): void {
    const nextSelection = new Set(
      expandSelectionUnitIds(this.entities, [...this.selection]),
    )
    if (this.hoveredId !== null) {
      const hovered = this.getEntityById(this.hoveredId)
      if (
        hovered === undefined ||
        !this.isEntityRendered(hovered) ||
        !this.canEntityHover(hovered)
      ) {
        this.hoveredId = null
        this.hoveredIds = new Set()
      } else {
        this.hoveredIds = new Set(this.getUnitIds(hovered))
      }
    } else {
      this.hoveredIds = new Set()
    }
    this.refreshCursor()
    this.updateSelection(nextSelection, null)
    this.renderEntities()
  }

  private addOverlayBox(
    bounds: CadBounds,
    stroke: string,
    fill: string | undefined,
    dashPattern: readonly number[] | undefined,
  ): void {
    // The overlay layer lives inside the Y-flipped viewport group, just like
    // the entity views. Its path therefore uses raw CAD coordinates (positive
    // Y up) rather than screen-flipped SVG path data. Negating Y twice made
    // the marquee and selection outlines render off-screen.
    const path = [
      `M ${bounds.minX} ${bounds.minY}`,
      `L ${bounds.maxX} ${bounds.minY}`,
      `L ${bounds.maxX} ${bounds.maxY}`,
      `L ${bounds.minX} ${bounds.maxY}`,
      'Z',
    ].join(' ')
    this.overlayLayer.add(
      new Path({
        path,
        stroke,
        strokeWidth: 1.4,
        strokeScaleFixed: true,
        strokeAlign: 'center',
        strokeCap: 'round',
        strokeJoin: 'round',
        hittable: false,
        ...(fill === undefined ? {} : { fill }),
        ...(dashPattern === undefined ? {} : { dashPattern: [...dashPattern] }),
      }),
    )
  }

  private renderOverlay(): void {
    this.overlayLayer.clear()
    if (this.exporting) return
    const activeGroups = new Set<string>()
    const activeBlocks = new Set<string>()
    for (const entity of this.entities) {
      if (!this.isEntityRendered(entity) || !this.selection.has(entity.id)) {
        continue
      }
      if (entity.groupId !== undefined) activeGroups.add(entity.groupId)
      if (entity.blockInstanceId !== undefined) {
        activeBlocks.add(entity.blockInstanceId)
      }
    }

    if (activeGroups.size > 0 || activeBlocks.size > 0) {
      const groupBounds = new Map<string, CadBounds>()
      const blockBounds = new Map<string, CadBounds>()
      for (const entity of this.entities) {
        if (!this.isEntityRendered(entity)) continue
        const view = this.entityViews.get(entity.id)
        if (!view) continue
        view.updateLayout()
        // Resolve bounds relative to the world layer, not the zoomed viewport.
        const box = view.getBounds('box', this.worldLayer)
        if (box.width === null || box.height === null) continue
        const bounds: CadBounds = {
          minX: box.x,
          minY: box.y,
          maxX: box.x + box.width,
          maxY: box.y + box.height,
        }
        const targets: [Map<string, CadBounds>, string | undefined][] = [
          [groupBounds, entity.groupId],
          [blockBounds, entity.blockInstanceId],
        ]
        for (const [map, key] of targets) {
          if (key === undefined) continue
          if (key !== undefined) {
            if (map === groupBounds && !activeGroups.has(key)) continue
            if (map === blockBounds && !activeBlocks.has(key)) continue
          }
          const current = map.get(key)
          map.set(
            key,
            current === undefined
              ? { ...bounds }
              : {
                  minX: Math.min(current.minX, bounds.minX),
                  minY: Math.min(current.minY, bounds.minY),
                  maxX: Math.max(current.maxX, bounds.maxX),
                  maxY: Math.max(current.maxY, bounds.maxY),
                },
          )
        }
      }
      for (const bounds of groupBounds.values()) {
        this.addOverlayBox(
          bounds,
          '#93c5fd',
          'rgba(96, 165, 250, 0.06)',
          [6, 4],
        )
      }
      for (const bounds of blockBounds.values()) {
        this.addOverlayBox(
          bounds,
          '#fbbf24',
          'rgba(251, 191, 36, 0.05)',
          [10, 5],
        )
      }
    }

    const zoom = this.getViewport().zoom
    for (const grip of this.selectedGrips()) {
      const half = 4 / zoom
      const [x, y] = grip.point
      this.addOverlayBox(
        { minX: x - half, maxX: x + half, minY: y - half, maxY: y + half },
        '#eff6ff',
        grip.kind === 'move' ? '#2563eb' : '#0891b2',
        undefined,
      )
    }
    const snap = this.gesture?.kind === 'entity' ? this.gesture.snap : undefined
    if (snap !== undefined) {
      const half = 6 / zoom
      const [x, y] = snap.point
      this.addOverlayBox(
        { minX: x - half, maxX: x + half, minY: y - half, maxY: y + half },
        '#4ade80',
        undefined,
        undefined,
      )
    }

    if (this.marqueePreview !== null) {
      const { bounds, mode } = this.marqueePreview
      if (mode === 'window') {
        this.addOverlayBox(
          bounds,
          '#7dd3fc',
          'rgba(56, 189, 248, 0.14)',
          undefined,
        )
      } else {
        this.addOverlayBox(
          bounds,
          '#86efac',
          'rgba(74, 222, 128, 0.12)',
          [7, 4],
        )
      }
    }
  }

  /**
   * Tests one candidate in isolation so a generous tolerance on another node
   * cannot make this target appear hit.
   */
  private pickNodeWithin(
    point: CadPoint,
    target: UI,
    hitTolerance: number,
  ): boolean {
    const screenPoint = this.cadToScreen(point)
    const pickable = target as UI & {
      pick?: (
        hitPoint: CadScreenPoint,
        options: { hitRadius: number; ignoreHittable: boolean },
      ) => { target?: UI }
    }
    // Branch nodes expose a picker scoped to their own children. Leaves use
    // their direct geometry test with the candidate made visible to the picker.
    if (typeof pickable.pick === 'function') {
      const hit = pickable.pick(screenPoint, {
        hitRadius: hitTolerance,
        ignoreHittable: true,
      })
      let cursor: unknown = hit.target
      while (cursor !== null && cursor !== undefined) {
        if (cursor === target) return true
        cursor = (cursor as { parent?: unknown }).parent
      }
      return false
    }
    const previousHittable = target.hittable
    target.hittable = true
    try {
      return target.hit(screenPoint, hitTolerance)
    } finally {
      target.hittable = previousHittable
    }
  }

  private findHitTarget(point: CadPoint): CadEntityHitTarget | null {
    for (let index = this.entities.length - 1; index >= 0; index -= 1) {
      const entity = this.entities[index]
      if (!this.isEntityRendered(entity) || !this.isEntityInteractive(entity)) {
        continue
      }
      const view = this.entityViews.get(entity.id)
      if (!view) continue
      const entityInteraction = resolveEntityInteraction(
        this.interaction,
        entity.interaction,
      )
      // Explicit custom parts win over their owning entity's CAD geometry.
      // Entities are visited in reverse paint order, so a topmost lower-entity
      // node is never bypassed by an older custom-rendered entity.
      for (
        let partIndex = this.customHitTargets.length - 1;
        partIndex >= 0;
        partIndex -= 1
      ) {
        const custom = this.customHitTargets[partIndex]
        if (custom.entityId !== entity.id) continue
        const interaction = resolveTargetInteraction(
          this.interaction,
          entity.interaction,
          custom.interaction,
        )
        if (this.pickNodeWithin(point, custom.node, interaction.hitTolerance)) {
          return { entity, interaction }
        }
      }
      const custom = this.customEntityIds.has(entity.id)
      if (entity instanceof CadDimension || custom) {
        const includeFill =
          custom &&
          (entity.type === 'circle' ||
            entity.type === 'ellipse' ||
            (entity instanceof CadPolyline && entity.closed) ||
            (entity instanceof CadSpline && entity.closed)) &&
          isFillVisible(this.resolveEffectiveStyle(entity))
        if (
          hitTestEntity(
            geometryData(entity),
            point,
            entityInteraction.hitTolerance / this.getViewport().zoom,
            includeFill ? { includeFill: true } : undefined,
          )
        ) {
          return { entity, interaction: entityInteraction }
        }
        continue
      }
      // Picking uses Leafer's own stroke/fill aware hit testing. The view is
      // hidden from canvas-level pointer routing, so temporarily enable it.
      const viewNode = view as unknown as UI & { updateLayout(): void }
      const previousHittable = viewNode.hittable
      viewNode.hittable = true
      try {
        viewNode.updateLayout()
        // Leafer picking takes a screen location and a screen-pixel radius.
        const hit = this.worldLayer.pick(this.cadToScreen(point), {
          hitRadius: entityInteraction.hitTolerance,
        })
        if (hit.target === viewNode) {
          return { entity, interaction: entityInteraction }
        }
      } finally {
        viewNode.hittable = previousHittable
      }
    }
    return null
  }

  private pointerInfo(clientX: number, clientY: number): ResolvedPointer {
    const rect = this.host.getBoundingClientRect()
    const screenPoint: CadScreenPoint = {
      x: clientX - rect.left,
      y: clientY - rect.top,
    }
    return { screenPoint, point: this.screenToCad(screenPoint) }
  }

  private updateHoverFromPointer(
    pointer: ResolvedPointer,
    originalEvent: PointerEvent | MouseEvent,
  ): void {
    const blocked =
      (this.gesture?.kind === 'entity' && this.gesture.dragging) ||
      (this.gesture?.kind === 'marquee' && this.gesture.active)
    if (blocked) return
    // Pointer tracking only needs a hit for highlighting or the click cursor.
    // Still refresh the cursor below, since selection grips can be active.
    const hit =
      this.interaction.hover || this.interaction.click
        ? this.findHitTarget(pointer.point)
        : null
    this.pointerEntityId = hit?.entity.id ?? null
    this.pointerInteraction = hit?.interaction
    this.setHoveredEntity(
      hit !== null && hit.interaction.hover ? hit.entity : null,
      pointer,
      originalEvent,
    )
  }

  private setHoveredEntity(
    entity: CadEntity | null,
    pointer: ResolvedPointer,
    originalEvent: PointerEvent | MouseEvent,
  ): void {
    const nextId = entity?.id ?? null
    if (nextId === this.hoveredId) {
      this.refreshCursor()
      return
    }

    const previousEntity =
      this.hoveredId === null
        ? null
        : (this.getEntityById(this.hoveredId) ?? null)
    const previousUnitIds =
      previousEntity === null ? [] : this.getUnitIds(previousEntity)
    const nextUnitIds = entity === null ? [] : this.getUnitIds(entity)
    this.hoveredId = nextId
    this.hoveredIds = new Set(nextUnitIds)
    this.refreshCursor()
    this.renderEntities()

    if (previousEntity !== null && previousEntity.id !== nextId) {
      this.dispatchEntityEvent(
        'hoverEnd',
        previousEntity,
        originalEvent,
        pointer,
        {
          affectedIds: [...previousUnitIds],
        },
      )
    }
    if (entity !== null) {
      this.dispatchEntityEvent('hover', entity, originalEvent, pointer, {
        affectedIds: [...nextUnitIds],
      })
    }
  }

  private refreshCursor(): void {
    if (this.gesture?.kind === 'marquee' && this.gesture.active) {
      this.host.style.cursor = 'crosshair'
      return
    }
    if (this.gesture?.kind === 'entity' && this.gesture.dragging) {
      this.host.style.cursor = 'grabbing'
      return
    }
    if (
      this.lastPointerScreen !== null &&
      this.findGrip(this.lastPointerScreen) !== null
    ) {
      this.host.style.cursor = 'grab'
      return
    }
    this.host.style.cursor =
      this.pointerEntityId !== null &&
      this.interaction.click &&
      this.pointerInteraction?.click
        ? 'pointer'
        : ''
  }

  private releasePointerCapture(gesture: PointerGesture): void {
    if (!gesture.captured) return
    gesture.captured = false
    try {
      if (this.host.hasPointerCapture(gesture.pointerId)) {
        this.host.releasePointerCapture(gesture.pointerId)
      }
    } catch {
      // The pointer may already have been released by the browser.
    }
  }

  private tryBeginDrag(
    gesture: EntityDragGesture,
    originalEvent: PointerEvent,
    pointer: ResolvedPointer,
  ): void {
    const entity = this.getEntityById(gesture.entityId)
    if (entity === undefined || !this.canApplyEntityDrag(entity, gesture)) {
      this.endPendingGesture(gesture, true)
      return
    }

    const event = this.dispatchEntityEvent(
      'dragStart',
      entity,
      originalEvent,
      pointer,
      {
        startPoint: gesture.startPoint,
        delta: [0, 0],
        affectedIds: [...gesture.affectedIds],
        grip: this.gripSnapshot(gesture),
      },
    )
    if (this.gesture !== gesture) return
    if (event.defaultPrevented || !this.canApplyEntityDrag(entity, gesture)) {
      this.endPendingGesture(gesture, true)
      return
    }

    gesture.dragging = true
    this.draggingIds = new Set(gesture.affectedIds)

    if (this.interaction.hover && gesture.interaction.hover) {
      this.pointerEntityId = entity.id
      this.pointerInteraction = gesture.interaction
      this.setHoveredEntity(entity, pointer, originalEvent)
    }
    this.refreshCursor()
    this.renderEntities()
    if (this.gesture === gesture && !gesture.clickToPlace)
      this.dragGestureByPointer(gesture, originalEvent, pointer)
  }

  private dragGestureByPointer(
    gesture: EntityDragGesture,
    originalEvent: PointerEvent | KeyboardEvent,
    pointer: ResolvedPointer,
  ): void {
    const entity = this.getEntityById(gesture.entityId)
    if (entity === undefined || !this.canApplyEntityDrag(entity, gesture)) {
      this.cancelActiveGesture(gesture, originalEvent, pointer)
      return
    }

    const [gripX, gripY] = gesture.grip.point
    const raw: CadPoint = [
      gripX + pointer.point[0] - gesture.startPoint[0],
      gripY + pointer.point[1] - gesture.startPoint[1],
    ]
    // Precise snap wins; otherwise constrain the drop point along the CAD
    // X/Y axis that passes through the starting grip.
    const snap = this.objectSnapEnabled
      ? findObjectSnaps(
          this.snapReferences(gesture),
          raw,
          SNAP_RADIUS / this.getViewport().zoom,
        )[0]
      : undefined
    let point: CadPoint
    if (snap !== undefined) {
      point = snap.point
    } else if (this.orthoEnabled || gesture.shiftKey) {
      const offsetX = raw[0] - gripX
      const offsetY = raw[1] - gripY
      point =
        Math.abs(offsetX) >= Math.abs(offsetY)
          ? [raw[0], gripY]
          : [gripX, raw[1]]
    } else {
      point = raw
    }

    const delta: CadPoint = [point[0] - gripX, point[1] - gripY]
    const [previousX, previousY] = gesture.appliedDelta
    if (delta[0] === previousX && delta[1] === previousY) {
      const snapChanged =
        gesture.snap?.kind !== snap?.kind ||
        (snap !== undefined &&
          (gesture.snap === undefined ||
            gesture.snap.point[0] !== snap.point[0] ||
            gesture.snap.point[1] !== snap.point[1]))
      if (snapChanged) {
        gesture.snap = snap
        this.renderOverlay()
      }
      return
    }
    if (!point.every(Number.isFinite)) return
    if (!this.applyGripPreview(gesture, point)) return
    gesture.appliedDelta = delta
    gesture.snap = snap
    this.renderEntities()
    this.dispatchEntityEvent('drag', entity, originalEvent, pointer, {
      startPoint: gesture.startPoint,
      delta: gesture.appliedDelta,
      affectedIds: [...gesture.affectedIds],
      grip: this.gripSnapshot(gesture),
    })
  }

  /** A copy of the drag grip suitable for handing to event listeners. */
  private gripSnapshot(gesture: EntityDragGesture): CadEntityGrip {
    return {
      kind: gesture.grip.kind,
      point: [...gesture.grip.point],
      ...(gesture.grip.index === undefined
        ? {}
        : { index: gesture.grip.index }),
    }
  }

  /**
   * Computes and validates the preview geometry for `point`, then commits it
   * to the live entities. Returns `false` (keeping the last valid frame) when
   * the edit produces invalid geometry.
   */
  private applyGripPreview(
    gesture: EntityDragGesture,
    point: CadPoint,
  ): boolean {
    const next = new Map<string, CadEntityData>()
    try {
      if (gesture.grip.kind === 'move') {
        const deltaX = point[0] - gesture.grip.point[0]
        const deltaY = point[1] - gesture.grip.point[1]
        for (const id of gesture.affectedIds) {
          const original = gesture.originalData.get(id)
          if (original === undefined) continue
          next.set(
            id,
            validateEntity(translateEntityData(original, deltaX, deltaY)),
          )
        }
      } else {
        const original = gesture.originalData.get(gesture.entityId)
        if (original === undefined) return false
        next.set(
          gesture.entityId,
          validateEntity(editEntityGrip(original, gesture.grip, point)),
        )
      }
    } catch {
      return false
    }
    return this.applyEntityDataSnapshot(next)
  }

  private applyEntityDataSnapshot(next: Map<string, CadEntityData>): boolean {
    try {
      for (const [id, data] of next) {
        const entity = this.getEntityById(id)
        if (entity === undefined) continue
        applyEntityGeometry(entity, data)
      }
      return true
    } catch {
      return false
    }
  }

  private *snapReferences(
    gesture?: EntityDragGesture,
    polylinePoints?: readonly CadPoint[],
  ): IterableIterator<CadEntityData> {
    // Draft vertices are not in the document yet, but participate in the same
    // snap pass so their segments can intersect the rest of the drawing.
    if (polylinePoints?.length) {
      yield { type: 'polyline', id: '', points: [...polylinePoints] }
    }
    const affected = new Set(gesture?.affectedIds)
    for (const entity of this.entities) {
      if (!affected.has(entity.id) && this.isEntityRendered(entity))
        yield geometryData(entity)
    }
  }

  private *tangentReferences(): IterableIterator<CadEntityData> {
    for (let index = this.entities.length - 1; index >= 0; index -= 1) {
      const entity = this.entities[index]
      if (
        (entity.type === 'line' ||
          entity.type === 'polyline' ||
          entity.type === 'circle' ||
          entity.type === 'arc') &&
        this.isEntityRendered(entity) &&
        this.isEntityInteractive(entity)
      ) {
        yield entity.toObject()
      }
    }
  }

  private refreshGripDrag(originalEvent: KeyboardEvent | null): void {
    const gesture = this.gesture
    if (gesture?.kind === 'entity' && gesture.dragging) {
      this.dragGestureByPointer(
        gesture,
        originalEvent ?? gesture.lastEvent,
        gesture.lastPointer,
      )
    }
  }

  private restoreGripGeometry(gesture: EntityDragGesture): void {
    this.applyEntityDataSnapshot(gesture.originalData)
    gesture.appliedDelta = [0, 0]
  }

  private cancelActiveGesture(
    gesture: PointerGesture,
    originalEvent: PointerEvent | KeyboardEvent,
    pointer: ResolvedPointer,
  ): void {
    if (this.gesture !== gesture) return
    this.gesture = null
    this.releasePointerCapture(gesture)
    this.ignoreClick = true

    if (gesture.kind === 'marquee') {
      this.marqueePreview = null
      this.refreshCursor()
      this.renderOverlay()
      this.updateHoverFromPointer(gesture.lastPointer, gesture.lastEvent)
      return
    }
    if (!gesture.dragging) return

    this.restoreGripGeometry(gesture)
    this.draggingIds = new Set()
    this.refreshCursor()
    this.renderEntities()
    const entity = this.getEntityById(gesture.entityId)
    if (entity !== undefined) {
      this.dispatchEntityEvent('dragEnd', entity, originalEvent, pointer, {
        startPoint: gesture.startPoint,
        delta: [0, 0],
        affectedIds: [...gesture.affectedIds],
        canceled: true,
        grip: this.gripSnapshot(gesture),
      })
    }
    this.updateHoverFromPointer(gesture.lastPointer, gesture.lastEvent)
  }

  private endPendingGesture(
    gesture: PointerGesture,
    ignoreClick: boolean,
  ): void {
    if (this.gesture === gesture) this.gesture = null
    this.releasePointerCapture(gesture)
    if (ignoreClick) this.ignoreClick = true
  }

  private finishGestureForRender(): void {
    const gesture = this.gesture
    this.marqueePreview = null
    if (gesture === null) return
    this.gesture = null
    this.releasePointerCapture(gesture)
    if (gesture.kind === 'marquee') {
      this.refreshCursor()
      return
    }
    if (!gesture.dragging) return

    const entity = this.getEntityById(gesture.entityId)
    this.restoreGripGeometry(gesture)
    this.draggingIds = new Set()
    this.ignoreClick = true
    this.refreshCursor()
    if (entity !== undefined) {
      this.dispatchEntityEvent(
        'dragEnd',
        entity,
        gesture.lastEvent,
        gesture.lastPointer,
        {
          startPoint: gesture.startPoint,
          delta: [0, 0],
          affectedIds: [...gesture.affectedIds],
          canceled: true,
          grip: this.gripSnapshot(gesture),
        },
      )
    }
  }

  private getMarqueeState(
    gesture: MarqueeGesture,
    pointer: ResolvedPointer,
  ): { bounds: CadBounds; mode: CadBoxSelectMode } {
    const [startX, startY] = gesture.startPoint
    const [endX, endY] = pointer.point
    return {
      bounds: {
        minX: Math.min(startX, endX),
        minY: Math.min(startY, endY),
        maxX: Math.max(startX, endX),
        maxY: Math.max(startY, endY),
      },
      mode: endX < startX ? 'crossing' : 'window',
    }
  }

  private updateMarqueePreview(
    gesture: MarqueeGesture,
    pointer: ResolvedPointer,
  ): void {
    this.marqueePreview = this.getMarqueeState(gesture, pointer)
    this.renderOverlay()
  }

  private bindInteractions(): void {
    const options: AddEventListenerOptions = {
      signal: this.abortController.signal,
    }
    this.host.addEventListener('pointerdown', this.onPointerDown, options)
    this.host.addEventListener('pointermove', this.onPointerMove, options)
    this.host.addEventListener('pointerup', this.onPointerUp, options)
    this.host.addEventListener('pointercancel', this.onPointerCancel, options)
    this.host.addEventListener('pointerleave', this.onPointerLeave, options)
    this.host.addEventListener(
      'lostpointercapture',
      this.onLostPointerCapture,
      options,
    )
    this.host.addEventListener('click', this.onClick, options)
    this.host.addEventListener('dblclick', this.onDoubleClick, options)
    this.host.addEventListener('contextmenu', this.onContextMenu, options)
    this.host.addEventListener(
      'mousedown',
      (event) => {
        // Prevent browser autoscroll without blocking native pointer panning.
        if (
          event.button === 1 &&
          (this.interaction.pan || this.interaction.zoom)
        )
          event.preventDefault()
      },
      { ...options, capture: true },
    )
    this.host.addEventListener(
      'pointerdown',
      this.onViewportPointerDownCapture,
      { ...options, capture: true },
    )
    this.host.addEventListener('wheel', this.onViewportWheelCapture, {
      ...options,
      capture: true,
      passive: false,
    })
    window.addEventListener('keydown', this.onKeyDown, options)
    window.addEventListener('keyup', this.onKeyUp, options)
    window.addEventListener('blur', this.onWindowBlur, options)
  }

  private readonly onViewportPointerDownCapture = (
    event: PointerEvent,
  ): void => {
    if (
      this.interaction.zoom &&
      event.button === 1 &&
      event.pointerType === 'mouse' &&
      !event.defaultPrevented
    ) {
      this.middleClickDown = event
    } else {
      this.resetMiddleClick()
    }
    if (event.button !== 1 || !this.needsNavigationHitTest('pan')) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const hit = this.findHitTarget(pointer.point)
    if (hit === null || hit.interaction.pan) return
    // Native middle-button panning is captured by Leafer on the target phase.
    // Stopping it here also prevents a blocked target from falling through.
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  private resetMiddleClick(): void {
    this.middleClickDown = undefined
    this.previousMiddleClick = undefined
  }

  private finishMiddleClick(event: PointerEvent): void {
    const down = this.middleClickDown
    if (!down || down.pointerId !== event.pointerId || event.button !== 1)
      return
    this.middleClickDown = undefined
    const withinClickSlop = (start: PointerEvent) =>
      Math.hypot(
        event.clientX - start.clientX,
        event.clientY - start.clientY,
      ) <= 4
    if (!withinClickSlop(down) || event.timeStamp - down.timeStamp > 500) {
      this.resetMiddleClick()
      return
    }
    const previous = this.previousMiddleClick
    if (
      previous?.pointerId === event.pointerId &&
      event.timeStamp - previous.timeStamp <= 500 &&
      withinClickSlop(previous)
    ) {
      this.resetMiddleClick()
      this.fitToView()
    } else {
      this.previousMiddleClick = event
    }
  }

  private readonly onViewportWheelCapture = (event: WheelEvent): void => {
    if (!this.needsNavigationHitTest('zoom')) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const hit = this.findHitTarget(pointer.point)
    if (hit === null || hit.interaction.zoom) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  private needsNavigationHitTest(capability: 'pan' | 'zoom'): boolean {
    // Preserve native event routing with a disabled master switch: only a hit
    // suppresses the event. Otherwise, picking matters only if a target might
    // block navigation. Read live configs: custom renderers can retain entities.
    if (!this.interaction[capability]) return true
    const blocks = (config: CadInteractionConfig | undefined): boolean =>
      typeof config === 'object' && config[capability] === false
    return (
      this.entities.some((entity) => blocks(entity.interaction)) ||
      this.customHitTargets.some(
        ({ interaction }) => interaction === false || blocks(interaction),
      )
    )
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return
    this.ignoreClick = false
    this.suppressGripDoubleClick = false
    if (this.gesture !== null) {
      const gesture = this.gesture
      if (
        gesture.kind === 'entity' &&
        gesture.clickToPlace &&
        gesture.dragging &&
        gesture.pointerId === event.pointerId
      ) {
        gesture.placing = true
        this.ignoreClick = true
        this.suppressGripDoubleClick = true
        this.captureGesturePointer(gesture)
      }
      return
    }

    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = pointer.screenPoint

    this.updateHoverFromPointer(pointer, event)
    const grip = this.commandSelection
      ? null
      : this.findGrip(pointer.screenPoint)
    let gesture: PointerGesture
    if (grip !== null) {
      if (event.shiftKey || event.ctrlKey || event.metaKey) return
      const affectedIds =
        grip.entity.groupId === undefined &&
        grip.entity.blockInstanceId === undefined
          ? [grip.entity.id]
          : this.getUnitIds(grip.entity)
      const originalData = new Map<string, CadEntityData>()
      for (const memberId of affectedIds) {
        const member = this.getEntityById(memberId)
        if (member !== undefined) originalData.set(memberId, member.toObject())
      }
      gesture = {
        kind: 'entity',
        pointerId: event.pointerId,
        entityId: grip.entity.id,
        affectedIds,
        grip: {
          kind: grip.kind,
          point: [...grip.point],
          ...(grip.index === undefined ? {} : { index: grip.index }),
        },
        shiftKey: event.shiftKey,
        snap: undefined,
        interaction: grip.interaction,
        startScreen: pointer.screenPoint,
        startPoint: pointer.point,
        lastPointer: pointer,
        lastEvent: event,
        dragging: false,
        clickToPlace: event.pointerType === 'mouse',
        placing: false,
        captured: false,
        appliedDelta: [0, 0],
        originalData,
      }
    } else {
      if (
        !this.interaction.boxSelect ||
        this.findHitTarget(pointer.point) !== null
      )
        return
      gesture = {
        kind: 'marquee',
        pointerId: event.pointerId,
        dragThreshold: this.interaction.dragThreshold,
        startScreen: pointer.screenPoint,
        startPoint: pointer.point,
        lastPointer: pointer,
        lastEvent: event,
        captured: false,
        active: false,
      }
    }

    this.gesture = gesture
    this.captureGesturePointer(gesture)
  }

  private captureGesturePointer(gesture: PointerGesture): void {
    try {
      this.host.setPointerCapture(gesture.pointerId)
      gesture.captured = this.host.hasPointerCapture(gesture.pointerId)
    } catch {
      // Pointer capture is an optional enhancement for out-of-host dragging.
    }
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    const down = this.middleClickDown
    if (
      down?.pointerId === event.pointerId &&
      Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > 4
    )
      this.resetMiddleClick()
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = pointer.screenPoint
    const gesture = this.gesture

    if (gesture !== null && gesture.pointerId === event.pointerId) {
      gesture.lastPointer = pointer
      gesture.lastEvent = event
      const travel = Math.hypot(
        pointer.screenPoint.x - gesture.startScreen.x,
        pointer.screenPoint.y - gesture.startScreen.y,
      )

      if (gesture.kind === 'entity') {
        gesture.shiftKey = event.shiftKey
        if (gesture.dragging) {
          this.dragGestureByPointer(gesture, event, pointer)
          return
        }
        if (
          !gesture.clickToPlace &&
          travel >= gesture.interaction.dragThreshold
        ) {
          this.tryBeginDrag(gesture, event, pointer)
        }
        if (
          this.gesture !== null &&
          this.gesture.kind === 'entity' &&
          !this.gesture.dragging
        ) {
          this.updateHoverFromPointer(pointer, event)
        }
        return
      }

      if (!gesture.active) {
        if (travel < gesture.dragThreshold) return
        gesture.active = true
        this.setHoveredEntity(null, pointer, event)
        this.refreshCursor()
      }
      this.updateMarqueePreview(gesture, pointer)
      return
    }

    this.updateHoverFromPointer(pointer, event)
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.finishMiddleClick(event)
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = pointer.screenPoint
    const gesture = this.gesture
    if (gesture === null || gesture.pointerId !== event.pointerId) return
    gesture.lastPointer = pointer
    gesture.lastEvent = event

    if (gesture.kind === 'entity') {
      if (event.button !== 0) return
      if (gesture.clickToPlace) {
        this.ignoreClick = true
        this.suppressGripDoubleClick = true
        if (!gesture.dragging) {
          const travel = Math.hypot(
            pointer.screenPoint.x - gesture.startScreen.x,
            pointer.screenPoint.y - gesture.startScreen.y,
          )
          this.releasePointerCapture(gesture)
          if (travel > gesture.interaction.dragThreshold) {
            this.endPendingGesture(gesture, true)
            return
          }
          gesture.startPoint = pointer.point
          gesture.shiftKey = event.shiftKey
          this.tryBeginDrag(gesture, event, pointer)
          return
        }
        if (!gesture.placing) return
      }
      if (!gesture.dragging) {
        this.endPendingGesture(
          gesture,
          !(event.shiftKey || event.ctrlKey || event.metaKey),
        )
        return
      }
      gesture.shiftKey = event.shiftKey
      this.dragGestureByPointer(gesture, event, pointer)
      if (this.gesture !== gesture) return
      const entity = this.getEntityById(gesture.entityId)
      const finalDelta: CadPoint = [
        gesture.appliedDelta[0],
        gesture.appliedDelta[1],
      ]
      this.recordOperation(
        'drag',
        () => {
          this.gesture = null
          this.releasePointerCapture(gesture)
          this.ignoreClick = true
          this.draggingIds = new Set()
          this.refreshCursor()
          this.renderEntities()
          if (entity !== undefined) {
            this.dispatchEntityEvent('dragEnd', entity, event, pointer, {
              startPoint: gesture.startPoint,
              delta: finalDelta,
              affectedIds: [...gesture.affectedIds],
              grip: this.gripSnapshot(gesture),
            })
            if (finalDelta[0] !== 0 || finalDelta[1] !== 0) {
              this.emitEntitiesChange(
                { updatedIds: gesture.affectedIds },
                event,
              )
            }
          }
        },
        event,
      )
      return
    }

    if (!gesture.active) {
      this.endPendingGesture(gesture, false)
      return
    }

    const { bounds, mode } = this.getMarqueeState(gesture, pointer)
    this.gesture = null
    this.releasePointerCapture(gesture)
    this.marqueePreview = null
    this.ignoreClick = true

    const matched = matchEntitiesInBox(
      this.entities
        .filter(
          (entity) =>
            this.isEntityRendered(entity) && this.isEntityInteractive(entity),
        )
        .map(geometryData),
      bounds,
      mode,
    )
    const matchedIds = expandSelectionUnitIds(this.entities, matched)
    const modeForSelection = this.commandSelection
      ? 'multiple'
      : this.selectionMode
    const additive =
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      (modeForSelection === 'multiple' && !event.altKey)
    const previous = this.selection
    const next = selectionAfterBoxSelectUnits([...previous], matchedIds, {
      additive,
      altKey: event.altKey,
      selectionMode: modeForSelection,
    })

    this.updateSelection(new Set(next), event)
    this.renderOverlay()
    const delta = selectionDelta(previous, this.selection)
    this.emit('boxSelect', {
      type: 'boxSelect',
      mode,
      bounds: { ...bounds },
      entityIds: matchedIds,
      selectedIds: [...this.selection],
      addedIds: delta.addedIds,
      removedIds: delta.removedIds,
      additive,
      selectionMode: this.selectionMode,
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      screenStart: { ...gesture.startScreen },
      screenEnd: { ...pointer.screenPoint },
      originalEvent: event,
    })
    this.updateHoverFromPointer(pointer, event)
  }

  private readonly onPointerCancel = (event: PointerEvent): void => {
    this.resetMiddleClick()
    const gesture = this.gesture
    if (gesture === null || gesture.pointerId !== event.pointerId) return
    this.cancelActiveGesture(gesture, event, gesture.lastPointer)
  }

  private readonly onLostPointerCapture = (event: PointerEvent): void => {
    const gesture = this.gesture
    if (
      gesture === null ||
      gesture.pointerId !== event.pointerId ||
      !gesture.captured
    ) {
      return
    }
    gesture.captured = false
    this.cancelActiveGesture(gesture, event, gesture.lastPointer)
  }

  private readonly onPointerLeave = (event: PointerEvent): void => {
    this.resetMiddleClick()
    const busy =
      (this.gesture?.kind === 'entity' && this.gesture.dragging) ||
      (this.gesture?.kind === 'marquee' && this.gesture.active)
    if (busy) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = null
    this.pointerInteraction = undefined
    this.pointerEntityId = null
    this.setHoveredEntity(null, pointer, event)
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (this.ignoreClick) {
      this.ignoreClick = false
      return
    }
    if (!this.interaction.click) return

    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const toggle = event.shiftKey || event.ctrlKey || event.metaKey
    const commandSelection = this.commandSelection
    const target =
      (toggle && !commandSelection
        ? this.findGrip(pointer.screenPoint)
        : null) ?? this.findHitTarget(pointer.point)
    if (target === null) {
      if (
        !commandSelection &&
        this.clearSelectionOnBlankClick &&
        this.selection.size > 0
      )
        this.updateSelection(new Set(), event)
      return
    }
    if (!target.interaction.click) return
    const hit = target.entity

    const unitIds = this.getUnitIds(hit)
    const clickEvent = this.dispatchEntityEvent('click', hit, event, pointer, {
      affectedIds: [...unitIds],
    })
    if (clickEvent.defaultPrevented) return
    const next =
      commandSelection && !toggle
        ? [...new Set([...this.selection, ...unitIds])]
        : selectionAfterClickUnits(
            [...this.selection],
            unitIds,
            toggle,
            commandSelection || this.selectionMode === 'multiple',
          )
    this.updateSelection(new Set(next), event)
  }

  private readonly onDoubleClick = (event: MouseEvent): void => {
    if (this.suppressGripDoubleClick || !this.interaction.doubleClick) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const target = this.findHitTarget(pointer.point)
    if (target === null || !target.interaction.doubleClick) return
    const hit = target.entity
    this.dispatchEntityEvent('doubleClick', hit, event, pointer, {
      affectedIds: this.getUnitIds(hit),
    })
  }

  private readonly onContextMenu = (event: MouseEvent): void => {
    if (!this.interaction.contextMenu) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const target = this.findHitTarget(pointer.point)
    if (target !== null && !target.interaction.contextMenu) return
    const hit = target?.entity ?? null
    const selectedIds = this.getSelectedIds()
    const common = {
      canvas: this,
      point: [pointer.point[0], pointer.point[1]] as [number, number],
      screenPoint: { ...pointer.screenPoint },
      originalEvent: event,
      selectedIds,
    }
    let context: CadContextMenuContext
    if (hit === null) {
      context = { ...common, targetIds: selectedIds }
    } else {
      const unitIds = this.getUnitIds(hit)
      const contextEvent = this.dispatchEntityEvent(
        'contextMenu',
        hit,
        event,
        pointer,
        { affectedIds: unitIds },
      )
      if (contextEvent.defaultPrevented) return
      context = {
        ...common,
        entity: hit.clone(),
        entityId: hit.id,
        targetIds: this.selection.has(hit.id) ? selectedIds : [...unitIds],
      }
    }
    const data = this.getContextMenuData(context)
    let defaultPrevented = false
    this.emit('contextMenuRequest', {
      type: 'contextMenuRequest',
      ...data,
      get defaultPrevented() {
        return defaultPrevented
      },
      preventDefault() {
        defaultPrevented = true
        event.preventDefault()
      },
    })
    if (
      !defaultPrevented &&
      data.items.some((item) => !isCadResolvedContextMenuSeparatorData(item))
    ) {
      event.preventDefault()
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const path = event.composedPath?.()
    const draftingKey = event.key === 'F3' || event.key === 'F8'
    const inCommandPanel =
      draftingKey &&
      path?.includes(this.root) &&
      path.some(
        (target) =>
          target instanceof HTMLElement &&
          target.classList.contains('cad-create-panel'),
      )
    if (
      !inCommandPanel &&
      path?.some(
        (target) =>
          target instanceof HTMLElement &&
          target.classList.contains('cad-workbench-chrome'),
      )
    )
      return
    const gesture = this.gesture
    const active =
      gesture !== null &&
      ((gesture.kind === 'entity' && gesture.dragging) ||
        (gesture.kind === 'marquee' && gesture.active))
    if (event.key === 'Escape' && gesture !== null && active) {
      event.preventDefault()
      this.cancelActiveGesture(gesture, event, gesture.lastPointer)
      return
    }
    if (event.key === 'Shift') {
      this.updateGripShift(true, event)
      return
    }
    if (
      !this.destroyed &&
      draftingKey &&
      !event.defaultPrevented &&
      !event.isComposing &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      (inCommandPanel || !isEditableTarget(event.target))
    ) {
      event.preventDefault()
      if (!event.repeat) {
        this.setDraftingModes(
          event.key === 'F3' ? !this.objectSnapEnabled : this.objectSnapEnabled,
          event.key === 'F8' ? !this.orthoEnabled : this.orthoEnabled,
          event,
        )
      }
      return
    }
    if (
      !this.destroyed &&
      this.gesture === null &&
      !event.defaultPrevented &&
      !event.isComposing &&
      !event.repeat &&
      !isEditableTarget(event.target)
    ) {
      const action = this.actionRegistry.matchShortcut(event)
      if (action !== undefined) {
        event.preventDefault()
        const selectedIds = this.getSelectedIds()
        const screenPoint =
          this.lastPointerScreen === null
            ? undefined
            : { ...this.lastPointerScreen }
        const context: CadShortcutActionContext = {
          source: 'shortcut',
          canvas: this,
          selectedIds,
          targetIds: selectedIds,
          originalEvent: event,
          ...(screenPoint === undefined
            ? {}
            : { screenPoint, point: this.screenToCad(screenPoint) }),
        }
        this.actionRegistry.invoke(action, context)
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        const key = event.key.toLowerCase()
        if (key === 'z' || (key === 'y' && event.ctrlKey && !event.shiftKey)) {
          event.preventDefault()
          if (key === 'y' || event.shiftKey) this.redo(event)
          else this.undo(event)
        }
      }
    }
  }

  private updateGripShift(enabled: boolean, event: KeyboardEvent): void {
    const gesture = this.gesture
    if (gesture?.kind !== 'entity' || gesture.shiftKey === enabled) return
    gesture.shiftKey = enabled
    this.refreshGripDrag(event)
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === 'Shift') this.updateGripShift(false, event)
  }

  private readonly onWindowBlur = (): void => {
    this.resetMiddleClick()
    const gesture = this.gesture
    if (gesture !== null) {
      const active =
        (gesture.kind === 'entity' && gesture.dragging) ||
        (gesture.kind === 'marquee' && gesture.active)
      if (active) {
        this.cancelActiveGesture(
          gesture,
          gesture.lastEvent,
          gesture.lastPointer,
        )
      } else {
        this.endPendingGesture(gesture, true)
      }
    }
    this.refreshCursor()
  }

  private applyViewport(
    viewport: CadViewport,
    reason: CadViewportChangeReason = 'set',
    originalEvent: Event | null = null,
  ): void {
    const previousViewport = this.lastViewport
    const { zoom } = viewport
    // CAD uses a Y-up coordinate system; Leafer's native axis is Y-down.
    this.viewportLayer.set({
      x: this.viewportWidth / 2 - viewport.center[0] * zoom,
      y: this.viewportHeight / 2 + viewport.center[1] * zoom,
      scaleX: zoom,
      scaleY: -zoom,
    })
    const nextViewport = this.getViewport()
    if (nextViewport.zoom !== previousViewport.zoom) this.renderOverlay()
    this.lastViewport = {
      center: [nextViewport.center[0], nextViewport.center[1]],
      zoom: nextViewport.zoom,
    }
    this.emit('viewportChange', {
      type: 'viewportChange',
      viewport: {
        center: [nextViewport.center[0], nextViewport.center[1]],
        zoom: nextViewport.zoom,
      },
      previousViewport: {
        center: [previousViewport.center[0], previousViewport.center[1]],
        zoom: previousViewport.zoom,
      },
      reason,
      originalEvent,
    })
  }

  private bindViewportEvents(): void {
    const onChange = (reason: 'pan' | 'zoom') => (event: unknown) => {
      if (this.destroyed) return
      // Leafer viewport events keep the native input on `origin`.
      const candidate = isRecord(event) ? event.origin : null
      const originalEvent = candidate instanceof Event ? candidate : null
      const nextViewport = this.getViewport()
      const previousViewport = this.lastViewport
      if (
        nextViewport.zoom === previousViewport.zoom &&
        nextViewport.center[0] === previousViewport.center[0] &&
        nextViewport.center[1] === previousViewport.center[1]
      ) {
        return
      }
      this.lastViewport = {
        center: [nextViewport.center[0], nextViewport.center[1]],
        zoom: nextViewport.zoom,
      }
      if (nextViewport.zoom !== previousViewport.zoom) this.renderOverlay()
      this.emit('viewportChange', {
        type: 'viewportChange',
        viewport: {
          center: [nextViewport.center[0], nextViewport.center[1]],
          zoom: nextViewport.zoom,
        },
        previousViewport: {
          center: [previousViewport.center[0], previousViewport.center[1]],
          zoom: previousViewport.zoom,
        },
        reason,
        originalEvent,
      })
    }
    this.leafer.on('move', onChange('pan'))
    this.leafer.on('move.end', onChange('pan'))
    this.leafer.on('zoom', onChange('zoom'))
    this.leafer.on('zoom.end', onChange('zoom'))
  }

  private applyViewportInteractionOptions(): void {
    const pan = this.interaction.pan
    const zoom = this.interaction.zoom
    // The viewport plugin validates moves and scales against the Leafer config.
    const config = this.leafer.config
    if (config.move !== undefined) config.move.disabled = !pan
    if (config.zoom !== undefined) config.zoom.disabled = !zoom
    const interaction = this.leafer.interaction
    if (interaction === undefined) return
    // The wheel handler checks the interaction config before dispatching events.
    const interactionConfig = interaction.config
    if (interactionConfig.move !== undefined) {
      interactionConfig.move.disabled = !pan
    }
    if (interactionConfig.zoom !== undefined) {
      interactionConfig.zoom.disabled = !zoom
    }
    if (interactionConfig.wheel !== undefined) {
      interactionConfig.wheel.disabled = !zoom
    }
  }

  private handleHostResize(): void {
    if (this.destroyed) return
    const size = measureHost(this.host)
    if (
      size.width === this.viewportWidth &&
      size.height === this.viewportHeight
    ) {
      return
    }

    const viewport = this.getViewport()
    this.viewportWidth = size.width
    this.viewportHeight = size.height
    this.leafer.resize({
      width: size.width,
      height: size.height,
      pixelRatio: this.leafer.pixelRatio ?? 1,
    })
    this.applyViewport(viewport, 'resize')
  }

  private assertAlive(): void {
    if (this.destroyed) {
      throw new Error('CadCanvas has been destroyed')
    }
  }
}
