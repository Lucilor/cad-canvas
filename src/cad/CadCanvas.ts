import { Group, Leafer, Path, type IUI } from 'leafer-ui'
import '@leafer-in/scale-fixed'
import '@leafer-in/viewport'

import { getSceneBounds, buildPathData, type CadBounds } from './geometry'
import { createCadEntities } from './entities/factory'
import type { CadEntity } from './entities/CadEntity'
import { CadLayer } from './CadLayer'
import {
  normalizeCadDocument,
  parseCadDocument,
  resetCadDocumentIds,
  serializeCadDocument,
} from './document'
import { createCadUuid, readCadCloneOptions, readCadUuid } from './ids'
import { CadDocumentError } from './errors'
import { cloneCadProperties } from './json'
import {
  CAD_COLOR_BY_BLOCK,
  CAD_COLOR_BY_LAYER,
  CAD_DEFAULT_ACI_COLOR,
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
  resolveCadStyle,
  selectionDelta,
  type CadResolvedStyle,
} from './interaction'
import {
  expandSelectionUnitIds,
  matchEntitiesInBox,
  selectionAfterClickUnits,
  selectionAfterDragStartUnits,
} from './selection'
import type {
  CadBlockDefinition,
  CadBlockInsertOptions,
  CadBlockInstance,
  CadBoxSelectMode,
  CadCanvasEventHandler,
  CadCanvasEventHandlers,
  CadCanvasEventMap,
  CadCanvasEventName,
  CadCanvasOptions,
  CadCloneOptions,
  CadDocument,
  CadDocumentProperties,
  CadEntityInteractionEvent,
  CadEntityInput,
  CadGroupInput,
  CadGroupOptions,
  CadImportOptions,
  CadInteractionEventType,
  CadInteractionOptions,
  CadLayerData,
  CadLayerUpdate,
  CadLineCap,
  CadPoint,
  CadScreenPoint,
  CadSelectionChangeEvent,
  CadStateStyles,
  CadStyle,
  CadViewport,
} from './types'
import {
  validateDefaultStyle,
  validateInteractionOptions,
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

interface EntityDragGesture {
  kind: 'entity'
  pointerId: number
  entityId: string
  /** Every member of the hit entity's group/block; used for selection. */
  unitIds: string[]
  /** Every member moved by the drag, including group/block peers. */
  affectedIds: string[]
  startScreen: CadScreenPoint
  startPoint: CadPoint
  lastPoint: CadPoint
  /** Live pointer info for cancellation events that lack useful coordinates. */
  lastPointer: ResolvedPointer
  lastEvent: PointerEvent
  dragging: boolean
  captured: boolean
  appliedDelta: CadPoint
}

interface MarqueeGesture {
  kind: 'marquee'
  pointerId: number
  startScreen: CadScreenPoint
  startPoint: CadPoint
  lastPointer: ResolvedPointer
  lastEvent: PointerEvent
  captured: boolean
  active: boolean
}

type PointerGesture = EntityDragGesture | MarqueeGesture

interface EntityEventDetail {
  startPoint?: CadPoint
  delta?: CadPoint
  affectedIds?: string[]
  canceled?: boolean
}

type StoredListener = (event: never) => void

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
]

function isCadEventName(value: unknown): value is CadCanvasEventName {
  return (
    typeof value === 'string' &&
    (EVENT_NAMES as readonly string[]).includes(value)
  )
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string`)
  }
  return value.trim()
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
      )
      entities.push(...created)
      blockInstances.set(instanceId, {
        id: instanceId,
        blockName: definition.name,
        entityIds: created.map((entity) => entity.id),
        layer: instanceLayer,
        color: instanceColor,
      })
    }
  }

  assertKnownLayers(entities, layers)
  next.entities = createCadEntities(entities.map((entity) => entity.toObject()))
  return next
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
}

function cloneStateStyles(styles: CadStateStyles): CadStateStyles {
  const copy: CadStateStyles = {}
  if (styles.hover !== undefined) copy.hover = { ...styles.hover }
  if (styles.selected !== undefined) copy.selected = { ...styles.selected }
  if (styles.dragging !== undefined) copy.dragging = { ...styles.dragging }
  return copy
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
  private readonly leafer: Leafer
  private readonly viewportLayer: Group
  private readonly worldLayer: Group
  private readonly overlayLayer: Group
  /** Native Leafer views used for rendering, bounds and picking. */
  private readonly entityViews = new Map<string, CadEntityView>()
  private readonly resizeObserver: ResizeObserver
  private readonly abortController = new AbortController()
  private readonly listeners = new Map<
    CadCanvasEventName,
    Set<StoredListener>
  >()
  private interaction: Required<CadInteractionOptions>
  private readonly eventHandlers: CadCanvasEventHandlers
  private _id: string
  private _documentProperties: CadDocumentProperties
  private blockDefinitions: Map<string, CadBlockDefinition>
  private layers: Map<string, CadLayer>
  private blockReferences: Map<string, CadBlockInstance>

  private entities: CadEntity[] = []
  private defaultStyle: Partial<CadStyle>
  private stateStyles: CadStateStyles
  private viewportWidth: number
  private viewportHeight: number
  private destroyed = false
  private nextGroupNumber = 1
  private nextBlockInstanceNumber = 1

  private hoveredId: string | null = null
  private hoveredIds = new Set<string>()
  private selection = new Set<string>()
  private gesture: PointerGesture | null = null
  private draggingIds = new Set<string>()
  private resettingIds = false
  private marqueePreview: { bounds: CadBounds; mode: CadBoxSelectMode } | null =
    null
  private spacePressed = false
  private ignoreClick = false
  private lastPointerScreen: CadScreenPoint | null = null

  constructor(container: HTMLElement, options: CadCanvasOptions = {}) {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError('CadCanvas requires an HTMLElement container')
    }
    if (!isRecord(options)) {
      throw new TypeError('CadCanvas options must be an object')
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
        : readCadUuid(options.id, 'CadCanvas id')
    const documentProperties = cloneCadProperties(
      options.documentProperties ?? {},
      'document properties',
    )
    const baseEntities = createCadEntities(options.entities ?? [])
    const defaultStyle = validateDefaultStyle(options.defaultStyle)
    const stateStyles = validateStateStyles(options.stateStyles)
    const interaction = validateInteractionOptions(options.interaction)
    const requestedViewport = parsePartialViewport(options.viewport)
    const background = options.background ?? '#ffffff'
    const eventHandlers = validateEventHandlers(options.on)
    const layers = prepareInitialLayers(options.layers)
    const organization = prepareInitialOrganization(
      baseEntities,
      options,
      layers,
    )
    const entities = organization.entities

    const host = document.createElement('div')
    host.dataset.cadCanvas = 'true'
    host.style.position = 'relative'
    host.style.width = '100%'
    host.style.height = '100%'
    host.style.overflow = 'hidden'
    host.style.userSelect = 'none'
    host.style.touchAction = 'none'
    host.style.backgroundColor = background

    container.appendChild(host)
    const size = measureHost(host)

    let leafer: Leafer
    try {
      leafer = new Leafer({
        view: host,
        width: size.width,
        height: size.height,
        fill: background,
        type: 'design',
        zoom: { min: MIN_CAD_ZOOM, max: MAX_CAD_ZOOM },
        move: {
          holdSpaceKey: true,
          holdMiddleKey: true,
          holdRightKey: false,
          drag: false,
          scroll: false,
        },
        wheel: {
          zoomMode: 'mouse',
          zoomSpeed: 0.05,
          getMove: () => ({ x: 0, y: 0 }),
        },
        pointer: {
          preventDefaultMenu: true,
        },
      })
    } catch (error) {
      host.remove()
      throw error
    }

    this.host = host
    this.leafer = leafer
    this._id = id
    this._documentProperties = documentProperties
    this.entities = entities
    this.bindIdentityListeners(entities)
    this.layers = layers
    this.blockReferences = new Map(organization.blockInstances)
    this.defaultStyle = defaultStyle
    this.stateStyles = stateStyles
    this.interaction = interaction
    this.eventHandlers = eventHandlers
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
    this.renderEntities()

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

    this.resizeObserver = new ResizeObserver(() => {
      this.handleHostResize()
    })
    this.resizeObserver.observe(host)
  }

  /** Stable UUID of this canvas document. */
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
    return this
  }

  /** Returns a detached copy of the custom document-level JSON data. */
  getDocumentProperties(): CadDocumentProperties {
    this.assertAlive()
    return cloneCadProperties(this._documentProperties, 'document properties')
  }

  /** Atomically replaces the custom document-level JSON data. */
  setDocumentProperties(properties: CadDocumentProperties): void {
    this.assertAlive()
    const next = cloneCadProperties(properties, 'document properties')
    this._documentProperties = next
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
      documentProperties: document.properties,
      entities: document.entities,
      layers: document.layers,
      blocks: document.blocks,
      background: this.host.style.backgroundColor || '#ffffff',
      defaultStyle: this.getDefaultStyle(),
      stateStyles: this.getStateStyles(),
      interaction: this.getInteractionOptions(),
      viewport: this.getViewport(),
    })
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
    this.entities = entities
    this.bindIdentityListeners(entities)
    this.nextGroupNumber = 1
    this.nextBlockInstanceNumber = 1
    this.selection = new Set()
    this.hoveredId = null
    this.hoveredIds = new Set()
    this.draggingIds = new Set()
    this.marqueePreview = null
    this.ignoreClick = false
    this.refreshCursor()
    this.renderEntities()
    if (previousSelection.size > 0) {
      this.emitSelectionChange(previousSelection, this.selection, null)
    }
    this.fitToView()
  }

  /** Strictly parses version-1 JSON and imports it atomically. */
  importJson(json: string, options?: CadImportOptions): void {
    this.assertAlive()
    const resetId = readCadCloneOptions(options, 'Document import')
    const document = parseCadDocument(json)
    this.importDocument(document, { resetId })
  }

  /**
   * Subscribes to an interaction event. Returns an unsubscribe function.
   * Handlers are called in registration order against the live entity.
   */
  on<T extends CadCanvasEventName>(
    type: T,
    listener: CadCanvasEventHandler<T>,
  ): () => void {
    this.assertAlive()
    if (!isCadEventName(type)) {
      throw new TypeError(`Unknown CadCanvas event "${String(type)}"`)
    }
    if (typeof listener !== 'function') {
      throw new TypeError('CadCanvas event listener must be a function')
    }
    let listeners = this.listeners.get(type)
    if (listeners === undefined) {
      listeners = new Set<StoredListener>()
      this.listeners.set(type, listeners)
    }
    const stored = listener as unknown as StoredListener
    listeners.add(stored)
    return () => {
      this.off(type, listener)
    }
  }

  /** Removes a previously registered listener. Safe to call after destroy. */
  off<T extends CadCanvasEventName>(
    type: T,
    listener: CadCanvasEventHandler<T>,
  ): void {
    this.listeners.get(type)?.delete(listener as unknown as StoredListener)
  }

  /** Replaces all entities while preserving the current viewport. */
  render(entities: readonly CadEntityInput[]): void {
    this.assertAlive()
    const next = createCadEntities(entities)
    assertKnownLayers(next, this.layers)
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
        this.isEntityInteractive(hovered)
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
  }

  /** Returns deep copies of the entities owned by this canvas. */
  getEntities(): CadEntity[] {
    this.assertAlive()
    return this.entities.map((entity) => entity.clone())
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
    const created =
      layer instanceof CadLayer ? layer.clone() : new CadLayer(layer)
    if (this.layers.has(created.name)) {
      throw new RangeError(`CAD layer "${created.name}" already exists`)
    }
    if ([...this.layers.values()].some((layer) => layer.id === created.id)) {
      throw new RangeError(`CAD layer id "${created.id}" already exists`)
    }
    this.layers.set(created.name, created)
    return created.clone()
  }

  /**
   * Atomically updates a layer's color, visibility, or lock state. Entities on
   * a newly hidden or locked layer leave the selection and hover state.
   */
  updateLayer(name: string, update: CadLayerUpdate): CadLayer {
    this.assertAlive()
    const key = readNonEmptyString(name, 'Layer name')
    const current = this.layers.get(key)
    if (current === undefined) {
      throw new RangeError(`Unknown CAD layer "${key}"`)
    }
    if (!isRecord(update)) {
      throw new TypeError('Layer update must be an object')
    }
    const candidate = current.clone(update as CadLayerUpdate)
    this.finishGestureForRender()
    this.layers.set(key, candidate)
    this.reconcileAfterLayerUpdate()
    return candidate.clone()
  }

  /** Removes an unused, non-default layer. */
  removeLayer(name: string): void {
    this.assertAlive()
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
    this.layers.delete(key)
  }

  /** Replaces default styling and re-renders the current entities. */
  setDefaultStyle(style: Partial<CadStyle>): void {
    this.assertAlive()
    const next = validateDefaultStyle(style)
    this.defaultStyle = next
    this.renderEntities()
  }

  getDefaultStyle(): Partial<CadStyle> {
    this.assertAlive()
    return { ...this.defaultStyle }
  }

  /** Replaces the canvas-level hover, selected, and dragging styles. */
  setStateStyles(styles: CadStateStyles): void {
    this.assertAlive()
    this.stateStyles = validateStateStyles(styles)
    this.renderEntities()
  }

  getStateStyles(): CadStateStyles {
    this.assertAlive()
    return cloneStateStyles(this.stateStyles)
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
    this.finishGestureForRender()
    const hadSelectionMode =
      this.interaction.click || this.interaction.boxSelect
    this.interaction = validateInteractionOptions({
      ...this.interaction,
      ...options,
    })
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
    }
    this.refreshCursor()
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
    return id
  }

  /** Dissolves a group without changing entity geometry. Returns its member ids. */
  ungroup(groupId: string): string[] {
    this.assertAlive()
    const id = readNonEmptyString(groupId, 'Group id')
    const members = this.entities.filter((entity) => entity.groupId === id)
    if (members.length === 0) throw new RangeError(`Unknown CAD group "${id}"`)
    for (const entity of members) entity.groupId = undefined
    this.syncUnitsAfterOrganizationChange()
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
    return cloneBlockDefinition(definition)
  }

  /** Removes an unused block definition. Existing instances must be exploded first. */
  removeBlock(name: string): void {
    this.assertAlive()
    const key = readNonEmptyString(name, 'Block name')
    if (!this.blockDefinitions.has(key)) {
      throw new RangeError(`Unknown block definition "${key}"`)
    }
    if (this.entities.some((entity) => entity.blockName === key)) {
      throw new RangeError(`Cannot remove block "${key}" while instances exist`)
    }
    this.blockDefinitions.delete(key)
  }

  /** Inserts a block instance at `point`. Rotation and scale use that point as pivot. */
  insertBlock(
    blockName: string,
    point: CadPoint,
    options: CadBlockInsertOptions = {},
  ): CadBlockInstance {
    this.assertAlive()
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
    )
    const combined = createCadEntities([
      ...this.entities.map((entity) => entity.toObject()),
      ...inserted.map((entity) => entity.toObject()),
    ])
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
    }
    this.blockReferences.set(instanceId, instance)
    this.syncBlockReferences()
    this.renderEntities()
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
    const id = readNonEmptyString(instanceId, 'Block instance id')
    const reference = this.blockReferences.get(id)
    if (reference !== undefined) {
      const materialized = this.materializeReferenceColor(
        reference.color,
        reference.layer,
      )
      for (const entity of this.entities) {
        if (
          entity.blockInstanceId === id &&
          entity.color === CAD_COLOR_BY_BLOCK
        ) {
          entity.color = materialized
        }
      }
    }
    const released = explodeBlockEntities(this.entities, id)
    this.syncBlockReferences()
    this.syncUnitsAfterOrganizationChange()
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
    this.applyViewport({
      center: readViewportCenter(viewport.center, 'CadCanvas viewport'),
      zoom: normalizeCadZoom(viewport.zoom),
    })
  }

  /** Fits all visible entities into the canvas, preserving aspect ratio. */
  fitToView(padding = 32): void {
    this.assertAlive()
    const bounds = getSceneBounds(
      this.entities
        .filter((entity) => this.isEntityRendered(entity))
        .map((entity) => entity.toObject()),
    )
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
    if (next) this.applyViewport(next)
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

  /** Destroys the Leafer instance, removes observers, and removes the host node. */
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.unbindIdentityListeners(this.entities)
    this.abortController.abort()
    if (this.gesture !== null) {
      this.releasePointerCapture(this.gesture)
      this.gesture = null
    }
    this.hoveredId = null
    this.hoveredIds.clear()
    this.draggingIds.clear()
    this.marqueePreview = null
    this.selection.clear()
    this.listeners.clear()
    this.resizeObserver.disconnect()
    this.leafer.destroy(true)
    this.host.remove()
  }

  private emit<T extends CadCanvasEventName>(
    type: T,
    event: CadCanvasEventMap[T],
  ): void {
    const listeners = this.listeners.get(type)
    if (listeners === undefined) return
    for (const listener of [...listeners]) {
      listener(event as never)
    }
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
      gesture.unitIds = gesture.unitIds.map((id) =>
        id === previousId ? nextId : id,
      )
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
    return entity.interactive && !this.getEntityLayer(entity).locked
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
        !this.isEntityInteractive(hovered)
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

  private resolveEffectiveStyle(entity: CadEntity): CadResolvedStyle {
    const hovered = this.hoveredIds.has(entity.id)
    const selected = this.selection.has(entity.id)
    const dragging = this.draggingIds.has(entity.id)
    const base = resolveCadStyle([this.defaultStyle, entity.style])
    const cadColor = this.resolveEntityColor(entity)
    if (cadColor !== undefined && entity.style?.stroke === undefined) {
      base.stroke = rgbToHex(cadColor)
    }

    return resolveCadStyle([
      base,
      hovered ? this.stateStyles.hover : undefined,
      hovered ? entity.hoverStyle : undefined,
      selected ? this.stateStyles.selected : undefined,
      selected ? entity.selectedStyle : undefined,
      dragging ? this.stateStyles.dragging : undefined,
      dragging ? entity.draggingStyle : undefined,
    ])
  }

  private renderEntities(): void {
    this.worldLayer.clear()
    this.entityViews.clear()

    for (const entity of this.entities) {
      if (!this.isEntityRendered(entity)) continue

      const style = this.resolveEffectiveStyle(entity)
      const fill = style.fill === undefined ? {} : { fill: style.fill }
      // A native Leafer clone keeps the entity's element separate from its view.
      const view = entity.element.clone() as unknown as CadEntityView
      view.updateLayout()
      view.set({
        name: entity.id,
        stroke: style.stroke,
        strokeWidth: style.strokeWidth,
        strokeScaleFixed: true,
        strokeAlign: 'center',
        strokeCap: strokeCapFor(style.lineCap),
        strokeJoin: style.lineJoin,
        opacity: style.opacity,
        hittable: false,
        ...fill,
      })
      this.entityViews.set(entity.id, view)
      this.worldLayer.add(view as unknown as IUI)
    }
    this.renderOverlay()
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

  private canDragEntity(entity: CadEntity): boolean {
    if (
      !this.interaction.drag ||
      !this.isEntityRendered(entity) ||
      !this.isEntityInteractive(entity) ||
      !entity.draggable
    ) {
      return false
    }
    return this.getUnitIds(entity).every((id) => {
      const member = this.getEntityById(id)
      return (
        member !== undefined &&
        this.isEntityRendered(member) &&
        this.isEntityInteractive(member) &&
        member.draggable
      )
    })
  }

  /** Atomically translates a set of entities, rolling back on a range error. */
  private translateEntities(
    ids: readonly string[],
    deltaX: number,
    deltaY: number,
  ): boolean {
    if (deltaX === 0 && deltaY === 0) return true
    let moved = 0
    try {
      for (const id of ids) {
        const entity = this.getEntityById(id)
        if (entity === undefined) continue
        entity.translate(deltaX, deltaY)
        moved += 1
      }
      return true
    } catch (error) {
      for (let index = moved - 1; index >= 0; index -= 1) {
        const entity = this.getEntityById(ids[index])
        if (entity === undefined) continue
        try {
          entity.translate(-deltaX, -deltaY)
        } catch {
          // Keep the last safe geometry if a rollback fails.
        }
      }
      if (error instanceof RangeError) return false
      throw error
    }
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
        !this.isEntityInteractive(hovered)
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
    const data = {
      id: 'overlay',
      type: 'polyline' as const,
      points: [
        [bounds.minX, bounds.minY] as CadPoint,
        [bounds.maxX, bounds.minY] as CadPoint,
        [bounds.maxX, bounds.maxY] as CadPoint,
        [bounds.minX, bounds.maxY] as CadPoint,
      ],
      closed: true,
    }
    this.overlayLayer.add(
      new Path({
        path: buildPathData(data),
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

  private findHitEntity(point: CadPoint): CadEntity | null {
    for (let index = this.entities.length - 1; index >= 0; index -= 1) {
      const entity = this.entities[index]
      if (!this.isEntityRendered(entity) || !this.isEntityInteractive(entity)) {
        continue
      }
      const view = this.entityViews.get(entity.id)
      if (!view) continue
      // Picking uses Leafer's own stroke/fill aware hit testing. The view is
      // hidden from canvas-level pointer routing, so temporarily enable it.
      view.hittable = true
      view.updateLayout()
      // Leafer picking takes a screen location and a screen-pixel hit radius.
      const hit = this.worldLayer.pick(this.cadToScreen(point), {
        hitRadius: this.interaction.hitTolerance,
      })
      view.hittable = false
      if (hit.target === view) {
        return entity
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
    if (!this.interaction.hover || blocked) return
    this.setHoveredEntity(
      this.findHitEntity(pointer.point),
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
    if (nextId === this.hoveredId) return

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
    if (this.spacePressed) {
      this.host.style.cursor = 'grab'
      return
    }
    if (this.hoveredId !== null) {
      const entity = this.getEntityById(this.hoveredId)
      if (entity !== undefined) {
        if (this.canDragEntity(entity)) {
          this.host.style.cursor = 'grab'
        } else if (this.interaction.click) {
          this.host.style.cursor = 'pointer'
        } else {
          this.host.style.cursor = ''
        }
        return
      }
    }
    this.host.style.cursor = ''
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
    if (entity === undefined || !this.canDragEntity(entity)) {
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
      },
    )
    if (event.defaultPrevented) {
      this.endPendingGesture(gesture, true)
      return
    }

    gesture.dragging = true
    gesture.lastPoint = [gesture.startPoint[0], gesture.startPoint[1]]
    gesture.appliedDelta = [0, 0]
    this.draggingIds = new Set(gesture.affectedIds)

    if (this.interaction.click) {
      const toggle =
        originalEvent.shiftKey || originalEvent.ctrlKey || originalEvent.metaKey
      const next = selectionAfterDragStartUnits(
        [...this.selection],
        gesture.unitIds,
        toggle,
      )
      this.updateSelection(new Set(next), originalEvent)
    }
    if (this.interaction.hover) {
      this.setHoveredEntity(entity, pointer, originalEvent)
    }
    this.refreshCursor()
    this.renderEntities()
  }

  private dragGestureByPointer(
    gesture: EntityDragGesture,
    originalEvent: PointerEvent,
    pointer: ResolvedPointer,
  ): void {
    const entity = this.getEntityById(gesture.entityId)
    if (entity === undefined || !this.canDragEntity(entity)) {
      this.cancelActiveGesture(gesture, originalEvent, pointer)
      return
    }

    const stepX = pointer.point[0] - gesture.lastPoint[0]
    const stepY = pointer.point[1] - gesture.lastPoint[1]
    if (stepX === 0 && stepY === 0) return

    if (!this.translateEntities(gesture.affectedIds, stepX, stepY)) return

    gesture.lastPoint = [pointer.point[0], pointer.point[1]]
    gesture.appliedDelta = [
      gesture.appliedDelta[0] + stepX,
      gesture.appliedDelta[1] + stepY,
    ]
    this.renderEntities()
    this.dispatchEntityEvent('drag', entity, originalEvent, pointer, {
      startPoint: gesture.startPoint,
      delta: gesture.appliedDelta,
      affectedIds: [...gesture.affectedIds],
    })
  }

  private restoreGestureTranslation(gesture: EntityDragGesture): void {
    const [deltaX, deltaY] = gesture.appliedDelta
    if (deltaX !== 0 || deltaY !== 0) {
      this.translateEntities(gesture.affectedIds, -deltaX, -deltaY)
    }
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

    this.restoreGestureTranslation(gesture)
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
    this.restoreGestureTranslation(gesture)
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
    window.addEventListener('keydown', this.onKeyDown, options)
    window.addEventListener('keyup', this.onKeyUp, options)
    window.addEventListener('blur', this.onWindowBlur, options)
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.ignoreClick = false
    if (event.button !== 0 || this.gesture !== null) return

    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = pointer.screenPoint
    if (this.spacePressed) {
      this.ignoreClick = true
      return
    }

    this.updateHoverFromPointer(pointer, event)
    const hit = this.findHitEntity(pointer.point)
    let gesture: PointerGesture
    if (hit !== null) {
      if (!this.interaction.drag || !this.canDragEntity(hit)) return
      const unitIds = this.getUnitIds(hit)
      gesture = {
        kind: 'entity',
        pointerId: event.pointerId,
        entityId: hit.id,
        unitIds,
        affectedIds: [...unitIds],
        startScreen: pointer.screenPoint,
        startPoint: pointer.point,
        lastPoint: pointer.point,
        lastPointer: pointer,
        lastEvent: event,
        dragging: false,
        captured: false,
        appliedDelta: [0, 0],
      }
    } else {
      if (!this.interaction.boxSelect) return
      gesture = {
        kind: 'marquee',
        pointerId: event.pointerId,
        startScreen: pointer.screenPoint,
        startPoint: pointer.point,
        lastPointer: pointer,
        lastEvent: event,
        captured: false,
        active: false,
      }
    }

    this.gesture = gesture
    try {
      this.host.setPointerCapture(event.pointerId)
      gesture.captured = this.host.hasPointerCapture(event.pointerId)
    } catch {
      // Pointer capture is an optional enhancement for out-of-host dragging.
    }
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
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
        if (gesture.dragging) {
          this.dragGestureByPointer(gesture, event, pointer)
          return
        }
        if (travel >= this.interaction.dragThreshold) {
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
        if (travel < this.interaction.dragThreshold) return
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
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = pointer.screenPoint
    const gesture = this.gesture
    if (gesture === null || gesture.pointerId !== event.pointerId) return
    gesture.lastPointer = pointer
    gesture.lastEvent = event

    if (gesture.kind === 'entity') {
      if (!gesture.dragging) {
        this.endPendingGesture(gesture, false)
        return
      }
      const entity = this.getEntityById(gesture.entityId)
      const finalDelta: CadPoint = [
        gesture.appliedDelta[0],
        gesture.appliedDelta[1],
      ]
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
        })
      }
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
        .map((entity) => entity.toObject()),
      bounds,
      mode,
    )
    const matchedIds = expandSelectionUnitIds(this.entities, matched)
    const additive = event.shiftKey || event.ctrlKey || event.metaKey
    const previous = this.selection
    let next: string[]
    if (event.altKey) {
      const matchedSet = new Set(matchedIds)
      next = [...previous].filter((id) => !matchedSet.has(id))
    } else if (additive) {
      next = [...new Set([...previous, ...matchedIds])]
    } else {
      next = [...matchedIds]
    }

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
    const busy =
      (this.gesture?.kind === 'entity' && this.gesture.dragging) ||
      (this.gesture?.kind === 'marquee' && this.gesture.active)
    if (busy) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    this.lastPointerScreen = null
    if (this.interaction.hover) {
      this.setHoveredEntity(null, pointer, event)
    }
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (this.ignoreClick) {
      this.ignoreClick = false
      return
    }
    if (this.spacePressed || !this.interaction.click) return

    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const hit = this.findHitEntity(pointer.point)
    if (hit === null) {
      if (this.selection.size > 0) this.updateSelection(new Set(), event)
      return
    }

    const unitIds = this.getUnitIds(hit)
    const clickEvent = this.dispatchEntityEvent('click', hit, event, pointer, {
      affectedIds: [...unitIds],
    })
    if (clickEvent.defaultPrevented) return
    const toggle = event.shiftKey || event.ctrlKey || event.metaKey
    const next = selectionAfterClickUnits([...this.selection], unitIds, toggle)
    this.updateSelection(new Set(next), event)
  }

  private readonly onDoubleClick = (event: MouseEvent): void => {
    if (this.spacePressed || !this.interaction.doubleClick) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const hit = this.findHitEntity(pointer.point)
    if (hit === null) return
    this.dispatchEntityEvent('doubleClick', hit, event, pointer, {
      affectedIds: this.getUnitIds(hit),
    })
  }

  private readonly onContextMenu = (event: MouseEvent): void => {
    if (!this.interaction.contextMenu) return
    const pointer = this.pointerInfo(event.clientX, event.clientY)
    const hit = this.findHitEntity(pointer.point)
    if (hit === null) return
    event.preventDefault()
    this.dispatchEntityEvent('contextMenu', hit, event, pointer, {
      affectedIds: this.getUnitIds(hit),
    })
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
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
    if (event.code !== 'Space' || isEditableTarget(event.target)) return
    if (this.lastPointerScreen !== null) event.preventDefault()
    if (!this.spacePressed) {
      this.spacePressed = true
      this.refreshCursor()
    }
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'Space' && this.spacePressed) {
      this.spacePressed = false
      this.refreshCursor()
    }
  }

  private readonly onWindowBlur = (): void => {
    this.spacePressed = false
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

  private applyViewport(viewport: CadViewport): void {
    const { zoom } = viewport
    // CAD uses a Y-up coordinate system; Leafer's native axis is Y-down.
    this.viewportLayer.set({
      x: this.viewportWidth / 2 - viewport.center[0] * zoom,
      y: this.viewportHeight / 2 + viewport.center[1] * zoom,
      scaleX: zoom,
      scaleY: -zoom,
    })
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
    this.applyViewport(viewport)
  }

  private assertAlive(): void {
    if (this.destroyed) {
      throw new Error('CadCanvas has been destroyed')
    }
  }
}
