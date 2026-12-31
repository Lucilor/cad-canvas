import type { CadEntity } from './entities/CadEntity'
import type { CadBounds } from './geometry'
import type { CadColor, CadColorInput, CadSerializedColor } from './color'
import type { CadContextMenuButton, CadContextMenuData } from './contextMenu'
import type { CadActionConfig } from './actions'
import type { CadLayer } from './CadLayer'
import type { CadCanvas } from './CadCanvas'
import type { CadResolvedStyle } from './interaction'
import type { IUI } from 'leafer-ui'

export type CadPoint = [x: number, y: number]

export type CadJsonPrimitive = string | number | boolean | null
export type CadJsonValue = CadJsonPrimitive | CadJsonObject | CadJsonValue[]
export interface CadJsonObject {
  [key: string]: CadJsonValue
}
/** JSON data owned by the document, separate from all built-in CAD fields. */
export type CadDocumentProperties = CadJsonObject

export interface CadCloneOptions {
  /** Generate a new UUID for the clone. Defaults to `false`. */
  resetId?: boolean
}

export interface CadImportOptions {
  /** Replace every document, layer, entity, and block member id. Defaults to `false`. */
  resetId?: boolean
}

/** MIME types supported by CadCanvas image encoding. */
export type CadImageType = 'image/png' | 'image/jpeg' | 'image/webp'

export interface CadImageExportOptions {
  /** Output pixels per CSS pixel. Must be finite and greater than zero. Defaults to `1`. */
  pixelRatio?: number
  /**
   * Opaque CSS background color. Defaults to the canvas background; `null`
   * produces transparent pixels where the format supports alpha.
   */
  background?: string | null
}

export interface CadImageEncodeOptions extends CadImageExportOptions {
  /** Encoding MIME type. Defaults to `image/png`. */
  type?: CadImageType
  /**
   * JPEG/WebP encoder quality in the range 0..1. Defaults to the browser's
   * default quality and has no effect on PNG.
   */
  quality?: number
}

export type CadLineCap = 'butt' | 'round' | 'square'
export type CadLineJoin = 'miter' | 'round' | 'bevel'
export type CadLineType =
  'Continuous' | 'Dashed' | 'Dotted' | 'DashDot' | 'ByLayer' | 'ByBlock'
export type CadLineWeight = number | 'ByLayer' | 'ByBlock'
export interface CadLineWeightSettings {
  visible: boolean
  defaultLayerWeight: number
  scale: number
}

export interface CadStyle {
  /** CSS color used for the outline. Defaults to `#1f2937`. */
  stroke?: string
  /** CSS color used to fill closed shapes. Closed shapes have no fill by default. */
  fill?: string
  /** Rendering-only width in CSS pixels. Not persisted in CAD documents. Defaults to `1`. */
  strokeWidth?: number
  lineCap?: CadLineCap
  lineJoin?: CadLineJoin
  /** Entity opacity in the range 0..1. Defaults to `1`. */
  opacity?: number
}

/** Canvas state style with a `color` shorthand for both stroke and fill. */
export interface CadStateStyle extends CadStyle {
  /** CSS color shorthand that sets both `stroke` and `fill`. */
  color?: string
}

/** Styles layered over an entity while it is hovered, selected, or dragged. */
export interface CadStateStyles {
  hover?: CadStateStyle
  selected?: CadStateStyle
  dragging?: CadStateStyle
}

export interface CadEntityDataBase {
  id: string
  /** Opaque, JSON-only user data kept separate from built-in CAD fields. */
  properties?: CadDocumentProperties
  /** Entities sharing a group id are selected, hovered, dragged, and transformed as one unit. */
  groupId?: string
  /** Identifies the block instance that owns this member entity. */
  blockInstanceId?: string
  /** Name of the block definition used to create this member entity. */
  blockName?: string
  /** CAD layer name. Defaults to `'0'`. */
  layer?: string
  /**
   * CAD color: ACI index `0..256` (0 = ByBlock, 256 = ByLayer), `#rgb`/`#rrggbb`,
   * `"ByLayer"`, `"ByBlock"`, or an RGB object. When set, it overrides the
   * canvas default stroke; an explicit `style.stroke` still takes precedence.
   */
  color?: CadColorInput
  lineType?: CadLineType
  lineWeight?: CadLineWeight
  visible?: boolean
  style?: CadStyle
  /**
   * Per-entity interaction settings. Omitted defaults to enabled capabilities;
   * `false` ignores the entity for picking, and an object refines individual
   * capabilities. Canvas-level switches remain the master switches.
   */
  interaction?: CadInteractionConfig
  /** Per-entity hover style, applied after the canvas-level hover style. */
  hoverStyle?: CadStyle
  /** Per-entity selected style, applied after the canvas-level selected style. */
  selectedStyle?: CadStyle
  /** Per-entity dragging style, applied after the canvas-level dragging style. */
  draggingStyle?: CadStyle
}

export interface CadLineData extends CadEntityDataBase {
  type: 'line'
  start: CadPoint
  end: CadPoint
}

export interface CadPolylineData extends CadEntityDataBase {
  type: 'polyline'
  points: CadPoint[]
  closed?: boolean
}

export interface CadSplineData extends CadEntityDataBase {
  type: 'spline'
  /** Interpolation points in CAD coordinates. The curve passes through every point. */
  points: CadPoint[]
  /** Connect the last point back to the first with continuous curvature. */
  closed?: boolean
}

export interface CadCircleData extends CadEntityDataBase {
  type: 'circle'
  center: CadPoint
  radius: number
}

export interface CadArcData extends CadEntityDataBase {
  type: 'arc'
  center: CadPoint
  radius: number
  /** Degrees, measured counter-clockwise from the CAD +X axis. */
  startAngle: number
  /** Degrees, measured counter-clockwise from the CAD +X axis. */
  endAngle: number
}

export interface CadEllipseData extends CadEntityDataBase {
  type: 'ellipse'
  center: CadPoint
  radiusX: number
  radiusY: number
  /** Rotation in degrees, counter-clockwise in CAD coordinates. */
  rotation?: number
}

export type CadMTextAlign =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export interface CadMTextData extends CadEntityDataBase {
  type: 'mtext'
  /** Anchor point in CAD coordinates. */
  position: CadPoint
  /** Plain text content. Newline characters create multiple paragraphs. */
  text: string
  /** Nominal character height in CAD units. */
  height: number
  /** Optional wrapping and layout width in CAD units. */
  width?: number
  /** Degrees, measured counter-clockwise from the CAD +X axis. */
  rotation?: number
  /** Alignment of the text box around `position`. Defaults to `top-left`. */
  align?: CadMTextAlign
  /** Optional [x, y] attachment within the box, from top-left [0, 0] to bottom-right [1, 1]. Overrides the attachment from `align`, not text justification. */
  anchor?: CadPoint
  fontFamily?: string
  /** Line-height multiplier. Defaults to `1.2`. */
  lineHeight?: number
}

export type CadDimensionType = 'linear' | 'aligned' | 'angular'
export type CadDimensionArrowType = 'closed' | 'open' | 'tick'
/** Supported DIMBLK arrow names; the empty name selects the default closed-filled arrow. */
export type CadDimensionArrowBlock = '' | 'OPEN' | 'OBLIQUE'
export type CadLinearDimensionAxis = 'horizontal' | 'vertical'

/** DIMSTYLE variables shared by named styles and per-dimension overrides. */
export interface CadDimensionStyleAttributes {
  /** Arrowhead for both ends. */
  dimblk?: CadDimensionArrowBlock
  /** Arrowhead size in drawing units. */
  dimasz?: number
  /** Nominal dimension text height in drawing units. */
  dimtxt?: number
  /** Distance from the definition point to the start of its extension line. */
  dimexo?: number
  /** Distance the extension line continues past the dimension line. */
  dimexe?: number
  /** Text spacing in drawing units, used as a signed text-center offset by this renderer. */
  dimgap?: number
  /** Positive multiplier for dimension style lengths. Defaults to `1`. */
  dimscale?: number
}

/** A named set of dimension style defaults. */
export interface CadDimensionStyleData extends CadDimensionStyleAttributes {
  id: string
  name: string
}

export type CadDimensionOverride = CadDimensionStyleAttributes

export interface CadDimensionDataBase extends CadEntityDataBase {
  type: 'dimension'
  /** Named style supplying defaults; omit to inherit built-in layout defaults. */
  dimensionStyleId?: string
  /** DIMSTYLE variables that override the inherited defaults for this dimension. */
  dimOverride?: CadDimensionOverride
  /** Explicit display text. When omitted, the measured value is generated. */
  textOverride?: string
  /** Explicit text center in CAD coordinates; omit to use automatic placement. */
  textPosition?: CadPoint
  /** Absolute text rotation in degrees; omit to follow the dimension geometry. */
  textRotation?: number
}

export interface CadLinearDimensionData extends CadDimensionDataBase {
  dimensionType: 'linear'
  start: CadPoint
  end: CadPoint
  /** A point on the dimension line, in CAD coordinates. */
  dimensionLinePoint: CadPoint
  axis: CadLinearDimensionAxis
  /**
   * Rotation of the linear measurement basis in degrees. Defaults to `0`.
   * This lets a transformed linear dimension remain linear at an arbitrary angle.
   */
  rotation?: number
}

export interface CadAlignedDimensionData extends CadDimensionDataBase {
  dimensionType: 'aligned'
  start: CadPoint
  end: CadPoint
  /** A point on the dimension line, in CAD coordinates. */
  dimensionLinePoint: CadPoint
}

export interface CadAngularDimensionData extends CadDimensionDataBase {
  dimensionType: 'angular'
  center: CadPoint
  start: CadPoint
  end: CadPoint
  /** Radius of the dimension arc in CAD units. */
  radius: number
}

export type CadDimensionData =
  CadLinearDimensionData | CadAlignedDimensionData | CadAngularDimensionData

/** Input shape accepted by entity constructors and factories. A missing id is generated once. */
interface CadEntityInputDataBase extends Omit<CadEntityDataBase, 'id'> {
  id?: string
}

export interface CadLineInputData extends CadEntityInputDataBase {
  type: 'line'
  start: CadPoint
  end: CadPoint
}

export interface CadPolylineInputData extends CadEntityInputDataBase {
  type: 'polyline'
  points: CadPoint[]
  closed?: boolean
}

export interface CadSplineInputData extends CadEntityInputDataBase {
  type: 'spline'
  points: CadPoint[]
  closed?: boolean
}

export interface CadCircleInputData extends CadEntityInputDataBase {
  type: 'circle'
  center: CadPoint
  radius: number
}

export interface CadArcInputData extends CadEntityInputDataBase {
  type: 'arc'
  center: CadPoint
  radius: number
  startAngle: number
  endAngle: number
}

export interface CadEllipseInputData extends CadEntityInputDataBase {
  type: 'ellipse'
  center: CadPoint
  radiusX: number
  radiusY: number
  rotation?: number
}

export interface CadMTextInputData extends CadEntityInputDataBase {
  type: 'mtext'
  position: CadPoint
  text: string
  height: number
  width?: number
  rotation?: number
  align?: CadMTextAlign
  /** Optional normalized attachment coordinates; see `CadMTextData.anchor`. */
  anchor?: CadPoint
  fontFamily?: string
  lineHeight?: number
}

interface CadDimensionInputDataBase
  extends Omit<CadDimensionDataBase, 'id'>, CadEntityInputDataBase {}

export interface CadLinearDimensionInputData extends CadDimensionInputDataBase {
  dimensionType: 'linear'
  start: CadPoint
  end: CadPoint
  dimensionLinePoint: CadPoint
  axis: CadLinearDimensionAxis
  rotation?: number
}

export interface CadAlignedDimensionInputData extends CadDimensionInputDataBase {
  dimensionType: 'aligned'
  start: CadPoint
  end: CadPoint
  dimensionLinePoint: CadPoint
}

export interface CadAngularDimensionInputData extends CadDimensionInputDataBase {
  dimensionType: 'angular'
  center: CadPoint
  start: CadPoint
  end: CadPoint
  radius: number
}

export type CadDimensionInputData =
  | CadLinearDimensionInputData
  | CadAlignedDimensionInputData
  | CadAngularDimensionInputData

export type CadEntityType =
  | CadLineData['type']
  | CadPolylineData['type']
  | CadSplineData['type']
  | CadCircleData['type']
  | CadArcData['type']
  | CadEllipseData['type']
  | CadMTextData['type']
  | CadDimensionData['type']

/** Plain, serialisable entity data accepted by the canvas and entity factory. */
export type CadEntityData =
  | CadLineData
  | CadPolylineData
  | CadSplineData
  | CadCircleData
  | CadArcData
  | CadEllipseData
  | CadMTextData
  | CadDimensionData

export type CadEntityInputData =
  | CadLineInputData
  | CadPolylineInputData
  | CadSplineInputData
  | CadCircleInputData
  | CadArcInputData
  | CadEllipseInputData
  | CadMTextInputData
  | CadDimensionInputData

/** A CadEntity subclass instance or the equivalent plain entity data. */
export type CadEntityInput = CadEntity | CadEntityInputData

export type CadMirrorAxis =
  | 'x'
  | 'y'
  | {
      /** A point on the mirror line, in CAD coordinates. */
      point: CadPoint
      /** Mirror line direction in degrees, counter-clockwise from +X. */
      angle: number
    }

export interface CadViewport {
  /** CAD coordinate shown at the center of the canvas. */
  center: CadPoint
  /** CSS pixels per CAD unit. */
  zoom: number
}

/** A CAD layer. Layer colors are concrete: ACI `1..255` or RGB. */
export interface CadLayerData {
  /** Layer id; any non-empty string is accepted. A UUID is generated when omitted. */
  id?: string
  name: string
  /** Opaque, JSON-only user data kept separate from built-in CAD fields. */
  properties?: CadDocumentProperties
  /** Concrete layer color. Defaults to ACI 7 (white). */
  color?: CadColorInput
  lineType?: CadLineType
  lineWeight?: CadLineWeight
  /** Hidden layers are not rendered and do not take part in hit testing or selection. Defaults to `true`. */
  visible?: boolean
  /** Locked layers still render, but their entities cannot be hovered, clicked, box-selected, or dragged. */
  locked?: boolean
}

/** Layer data emitted by validated objects and documents. */
export interface CadLayerOutputData extends CadLayerData {
  id: string
}

export interface CadLayerUpdate {
  /** A new unique name; surrounding whitespace is trimmed. Layer `'0'` cannot be renamed. */
  name?: string
  /** Replaces the layer's custom JSON data; omit to keep it unchanged. */
  properties?: CadDocumentProperties
  color?: CadColorInput
  lineType?: CadLineType
  lineWeight?: CadLineWeight
  visible?: boolean
  locked?: boolean
}

/** A named block definition with geometry stored relative to `basePoint`. */
export interface CadBlockDefinition {
  name: string
  basePoint: CadPoint
  entities: CadEntityData[]
}

export interface CadBlockInstance {
  id: string
  blockName: string
  entityIds: string[]
  /** Layer of the block reference, used when its color resolves to ByLayer. */
  layer: string
  /** Normalized reference color used by members with `color: 'ByBlock'`. */
  color: CadColor
  lineType?: CadLineType
  lineWeight?: CadLineWeight
}

/** Block reference entry in an exported CAD document. */
export interface CadDocumentBlockInstance extends Omit<
  CadBlockInstance,
  'color'
> {
  /** Portable reference color: an ACI index or lowercase `#rrggbb`. */
  color: CadSerializedColor
  lineType?: CadLineType
  lineWeight?: CadLineWeight
}

export interface CadGroupOptions {
  /** Explicit group id. When omitted, the canvas generates `group-1`, `group-2`, ... */
  id?: string
}

export interface CadGroupInput extends CadGroupOptions {
  entityIds: string[]
}

export interface CadBlockInsertOptions {
  /** Counter-clockwise rotation in degrees, applied around the insertion point. Defaults to `0`. */
  rotation?: number
  /** Uniform scale factor applied around the insertion point. Defaults to `1`. */
  scale?: number
  /** Explicit instance id. When omitted, the canvas generates `block-1`, `block-2`, ... */
  instanceId?: string
  /** Reference color inherited by members with `color: 'ByBlock'`. Defaults to ByLayer. */
  color?: CadColorInput
  /** Insert layer for the reference and its members. Defaults to each definition entity's layer. */
  layer?: string
  lineType?: CadLineType
  lineWeight?: CadLineWeight
}

export interface CadBlockInstanceInput extends CadBlockInsertOptions {
  blockName: string
  point: CadPoint
}

export interface CadScreenPoint {
  x: number
  y: number
}

export type CadInteractionEventType =
  | 'hover'
  | 'hoverEnd'
  | 'click'
  | 'doubleClick'
  | 'dragStart'
  | 'drag'
  | 'dragEnd'
  | 'contextMenu'

export type CadBoxSelectMode = 'window' | 'crossing'

/**
 * Pointer selection behaviour. `single` (default) replaces the selection with
 * each new pick; `multiple` adds newly picked entities to the current selection.
 */
export type CadSelectionMode = 'single' | 'multiple'

/** Fired after a marquee drag on empty canvas space has updated the selection. */
export interface CadBoxSelectEvent {
  type: 'boxSelect'
  /** Left-to-right selects fully enclosed entities; right-to-left selects touched entities. */
  mode: CadBoxSelectMode
  /** Selection rectangle in CAD coordinates. */
  bounds: CadBounds
  /** Entities (expanded to whole groups/blocks) matched by the rectangle. */
  entityIds: string[]
  selectedIds: string[]
  addedIds: string[]
  removedIds: string[]
  /**
   * `true` when the marquee accumulated into the previous selection instead of
   * replacing it: a modifier-driven add, or any non-`Alt` box select in
   * `multiple` mode.
   */
  additive: boolean
  /** Selection mode active when the marquee finished. */
  selectionMode: CadSelectionMode
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  screenStart: CadScreenPoint
  screenEnd: CadScreenPoint
  originalEvent: PointerEvent
}

/** Interaction switches and numeric tuning shared by the canvas, entities and custom parts. */
export interface CadInteractionOptions {
  /** Enable hover highlighting and hover events. Defaults to `true`. */
  hover?: boolean
  /** Enable click events and automatic selection. Defaults to `true`. */
  click?: boolean
  /** Enable double-click events. Defaults to `true`. */
  doubleClick?: boolean
  /** Enable left-button CAD dragging for this target. Defaults to `true`. */
  drag?: boolean
  /** Enable right-click events on entities. Defaults to `true`. */
  contextMenu?: boolean
  /** Enable drag-selection on empty canvas space for this entity. Defaults to `true`. */
  boxSelect?: boolean
  /** Enable viewport panning by dragging with the middle mouse button. Defaults to `true`. */
  pan?: boolean
  /** Enable pointer-centered wheel zooming and, at canvas level, middle-button double-click to fit. Defaults to `true`. */
  zoom?: boolean
  /** Extra hit-test tolerance around outlines, in CSS pixels. Defaults to `6`. */
  hitTolerance?: number
  /** Pointer travel threshold for box selection and touch/pen dragging, and maximum travel for a mouse grip pick. Defaults to `4` CSS pixels. */
  dragThreshold?: number
}

/**
 * A boolean enables or disables every capability on this target. An object
 * tunes individual capabilities; omitted keys inherit their defaults.
 */
export type CadInteractionConfig = boolean | CadInteractionOptions

/** What a grip edits: a whole-unit translation, or a specific shape point. */
export type CadGripKind =
  | 'move'
  | 'endpoint'
  | 'vertex'
  | 'edge'
  | 'node'
  | 'quadrant'
  | 'axis-end'
  | 'arc-start'
  | 'arc-mid'
  | 'arc-end'
  | 'width'
  | 'definition'
  | 'offset'
  | 'dimension-text'
  | 'radius'

/**
 * A grip point exposed for a selected entity. `point` is in CAD coordinates
 * and `index` identifies which vertex/point/axis a shape edit applies to.
 */
export interface CadEntityGrip {
  kind: CadGripKind
  point: CadPoint
  index?: number
}

/**
 * Initial drafting state. Object snap (`objectSnapEnabled`) and persistent
 * ortho (`orthoEnabled`) both default to off.
 */
export interface CadDraftingOptions {
  objectSnapEnabled?: boolean
  orthoEnabled?: boolean
}

/**
 * Payload shared by entity interaction events.
 *
 * `entity` is the live, canvas-owned instance. `delta` is the total CAD-space
 * translation since the drag started (and is `[0, 0]` for non-drag events).
 */
export interface CadEntityInteractionEvent {
  type: CadInteractionEventType
  entity: CadEntity
  entityId: string
  /** All entity ids moved together for drag events, including group and block members. */
  affectedIds: string[]
  /** The grip being dragged, when the interaction is a grip edit. */
  grip?: CadEntityGrip
  /** Pointer position in CAD coordinates. */
  point: CadPoint
  /** Pointer position where a drag started, in CAD coordinates. */
  startPoint: CadPoint
  /** Total applied drag translation in CAD coordinates. */
  delta: CadPoint
  /** Pointer position in CSS pixels, relative to the canvas host. */
  screenPoint: CadScreenPoint
  button: number
  buttons: number
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  originalEvent: MouseEvent | PointerEvent | KeyboardEvent
  /** `true` for a drag cancelled with Escape, pointercancel, or lost capture. */
  canceled: boolean
  readonly defaultPrevented: boolean
  /** Prevents the default selection for `click`, or the drag for `dragStart`. */
  preventDefault(): void
}

export interface CadSelectionChangeEvent {
  type: 'selectionChange'
  selectedIds: string[]
  addedIds: string[]
  removedIds: string[]
  /** `null` for programmatic selection changes or entity-list reconciliation. */
  originalEvent: Event | null
}

/** Fired when the pointer selection mode actually changes. */
export interface CadSelectionModeChangeEvent {
  type: 'selectionModeChange'
  selectionMode: CadSelectionMode
  previousSelectionMode: CadSelectionMode
}

export interface CadEntitiesChangeEvent {
  type: 'entitiesChange'
  /** Ids appended to the live entity list (for example by addEntity or paste). */
  addedIds: string[]
  /** Ids whose data or organization metadata changed in place. */
  updatedIds: string[]
  /** Ids removed from the live entity list. */
  removedIds: string[]
  /** The pointer event that finished a drag, or `null` for programmatic changes. */
  originalEvent: Event | null
}

export type CadViewportChangeReason = 'set' | 'fit' | 'pan' | 'zoom' | 'resize'

/** Fired after the CAD viewport changes, whether by API, fit, resize, or input. */
export interface CadViewportChangeEvent {
  type: 'viewportChange'
  viewport: CadViewport
  previousViewport: CadViewport
  reason: CadViewportChangeReason
  /** The wheel, pointer, or keyboard event that drove an interactive change. */
  originalEvent: Event | null
}

export type CadDocumentChangeReason =
  'import' | 'render' | 'resetIds' | 'properties' | 'undo' | 'redo'

/** Fired after an operation replaces or reconfigures the document. */
export interface CadDocumentChangeEvent {
  type: 'documentChange'
  reason: CadDocumentChangeReason
  document: CadDocument
}

export type CadHistoryChangeAction = 'commit' | 'undo' | 'redo' | 'clear'

/** Fired after the drawing history changes, once per logical operation. */
export interface CadHistoryChangeEvent {
  type: 'historyChange'
  action: CadHistoryChangeAction
  /** Operation being committed or replayed; `null` when history is cleared. */
  operation: string | null
  canUndo: boolean
  canRedo: boolean
  originalEvent: Event | null
}

export type CadLayersChangeAction = 'add' | 'update' | 'remove'

export interface CadLayersChangeEvent {
  type: 'layersChange'
  action: CadLayersChangeAction
  /** Snapshot of the added or updated layer, or of the layer before removal. */
  layer: CadLayer
  /** Snapshot before an update; `null` for additions and removals. */
  previousLayer: CadLayer | null
  /** All current layers, in definition order. */
  layers: CadLayer[]
}

export type CadBlocksChangeAction =
  'create' | 'remove' | 'insert' | 'explode' | 'undo' | 'redo'

export interface CadBlocksChangeEvent {
  type: 'blocksChange'
  action: CadBlocksChangeAction
  /** Block definition name. */
  name: string
  /** Detached definition snapshot (after an add, or before a removal). */
  block: CadBlockDefinition
  /** Inserted or exploded instance snapshot; `null` for definition-only operations. */
  instance: CadBlockInstance | null
  /** Live entity ids created by insert or released by explode. */
  affectedIds: string[]
}

export type CadClipboardChangeAction = 'copy' | 'clear' | 'import' | 'resetIds'

export interface CadClipboardChangeEvent {
  type: 'clipboardChange'
  action: CadClipboardChangeAction
  hasClipboard: boolean
  entityIds: string[]
  anchor: CadPoint | null
}

export interface CadStyleChangeEvent {
  type: 'styleChange'
  defaultStyle: Partial<CadStyle>
  stateStyles: CadStateStyles
  previousDefaultStyle: Partial<CadStyle>
  previousStateStyles: CadStateStyles
}

export interface CadDimensionStyleChangeEvent {
  type: 'dimensionStyleChange'
  action:
    'add' | 'update' | 'remove' | 'set-active' | 'import' | 'undo' | 'redo'
  styleId?: string
  activeStyleId: string
  styles: CadDimensionStyleData[]
}

export interface CadInteractionChangeEvent {
  type: 'interactionChange'
  options: Required<CadInteractionOptions>
  previousOptions: Required<CadInteractionOptions>
}

export type CadActionsChangeAction = 'register' | 'unregister'

export interface CadActionsChangeEvent {
  type: 'actionsChange'
  action: CadActionsChangeAction
  id: string
  actions: CadActionConfig[]
}

export interface CadContextMenuButtonsChangeEvent {
  type: 'contextMenuButtonsChange'
  action: CadActionsChangeAction
  id: string
  /** Custom buttons only, without the built-in or action-derived menu items. */
  buttons: CadContextMenuButton[]
}

/**
 * Data-only right-click request emitted by CadCanvas. CadCanvas never creates
 * or owns a context-menu UI; an application renders these resolved entries
 * itself and can call `canvas.invokeContextMenuAction(id, event.context)` when
 * an entry is chosen.
 */
export interface CadContextMenuRequestEvent extends CadContextMenuData {
  type: 'contextMenuRequest'
  readonly defaultPrevented: boolean
  /** Prevents the browser's native context menu. */
  preventDefault(): void
}

export interface CadDestroyEvent {
  type: 'destroy'
}

export interface CadDraftingChangeEvent {
  type: 'draftingChange'
  objectSnapEnabled: boolean
  /** Persistent orthographic mode; temporary Shift does not change this value. */
  orthoEnabled: boolean
  originalEvent: KeyboardEvent | null
}

export interface CadCanvasEventMap {
  hover: CadEntityInteractionEvent
  hoverEnd: CadEntityInteractionEvent
  click: CadEntityInteractionEvent
  doubleClick: CadEntityInteractionEvent
  dragStart: CadEntityInteractionEvent
  drag: CadEntityInteractionEvent
  dragEnd: CadEntityInteractionEvent
  /** Entity-level pre-hook fired before the data-only context-menu request. */
  contextMenu: CadEntityInteractionEvent
  /** Complete resolved context-menu data for an external UI. */
  contextMenuRequest: CadContextMenuRequestEvent
  boxSelect: CadBoxSelectEvent
  selectionChange: CadSelectionChangeEvent
  selectionModeChange: CadSelectionModeChangeEvent
  /** Fired after CRUD operations and context-menu organization actions change entities. */
  entitiesChange: CadEntitiesChangeEvent
  viewportChange: CadViewportChangeEvent
  documentChange: CadDocumentChangeEvent
  historyChange: CadHistoryChangeEvent
  layersChange: CadLayersChangeEvent
  blocksChange: CadBlocksChangeEvent
  clipboardChange: CadClipboardChangeEvent
  styleChange: CadStyleChangeEvent
  dimensionStyleChange: CadDimensionStyleChangeEvent
  interactionChange: CadInteractionChangeEvent
  draftingChange: CadDraftingChangeEvent
  actionsChange: CadActionsChangeEvent
  contextMenuButtonsChange: CadContextMenuButtonsChangeEvent
  destroy: CadDestroyEvent
}

export type CadCanvasEventName = keyof CadCanvasEventMap

/** Payload for application-defined events emitted with `canvas.emit(type, payload)`. */
export interface CadCanvasCustomEvent<T extends string = string> {
  type: T
  [key: string]: unknown
}

export type CadCanvasEventFor<T extends string> = T extends CadCanvasEventName
  ? CadCanvasEventMap[T]
  : CadCanvasCustomEvent<T>

export type CadCanvasEventHandler<T extends string = CadCanvasEventName> = (
  event: CadCanvasEventFor<T>,
) => void

export type CadCanvasEventHandlers = {
  [T in CadCanvasEventName]?: CadCanvasEventHandler<T>
}

/**
 * Detailed automatic color-inversion settings. Passing an object enables the
 * feature, just like `true`.
 */
export interface CadAutoInvertColorOptions {
  /**
   * Opaque CSS color to compare entity colors against instead of the canvas
   * background. Defaults to the canvas background.
   */
  referenceColor?: string
  /**
   * Lower bound for flipping colors, expressed as a WCAG contrast ratio.
   * Must be a finite number greater than or equal to 1. Defaults to 1.2.
   */
  threshold?: number
}

/** Enables/disables automatic color inversion, or tunes its reference and threshold. */
export type CadAutoInvertColor = boolean | CadAutoInvertColorOptions

/** Context passed to a custom entity renderer for the entity being drawn. */
export interface CadEntityRenderContext {
  /** Internal entity instance. Read its geometry and `properties` as data. */
  readonly entity: CadEntity
  /**
   * The built-in styled view. Return it (alone or with additional nodes) to
   * keep the default drawing, or omit it to replace the default drawing.
   */
  readonly defaultView: IUI
  /** Resolved style for this render pass, including active interaction states. */
  readonly style: CadResolvedStyle
  /** The owning canvas, for example to convert CAD coordinates to screen pixels. */
  readonly canvas: CadCanvas
}

/**
 * A custom-rendered node with optional canvas hit-testing. Without
 * `interaction`, the node is display-only, like a raw `IUI` result. Providing
 * `false` still registers the node as a hit target that blocks lower geometry.
 */
export interface CadEntityRenderPart {
  readonly node: IUI
  readonly interaction?: CadInteractionConfig
}

/** One node returned by a custom entity renderer. */
export type CadEntityRenderEntry = IUI | CadEntityRenderPart

/**
 * Returning an entry (or a flat array of entries) replaces the built-in
 * entity view. Returning `null` or `undefined` keeps the built-in view; an
 * empty array draws nothing. Each call must return fresh nodes.
 */
export type CadEntityRenderResult =
  | CadEntityRenderEntry
  | readonly CadEntityRenderEntry[]
  | null
  | undefined
  | void

/** Customizes how an entity is drawn without changing its CAD geometry. */
export type CadEntityRenderer = (
  context: CadEntityRenderContext,
) => CadEntityRenderResult

export interface CadCanvasOptions {
  /** Enable the built-in Leafer HTML menu and inspector. Off by default. */
  ui?: boolean | import('./workbench').CadWorkbenchOptions
  /** Remember canvas preferences in localStorage; pass false to disable, or supply an adapter. */
  persistence?: false | import('./canvasSettings').CadCanvasPersistenceOptions
  /** Canvas id; any non-empty string is accepted. A UUID is generated when omitted. */
  id?: string
  /** JSON-only document properties, kept separate from built-in CAD fields. */
  documentProperties?: CadDocumentProperties
  entities?: readonly CadEntityInput[]
  /** Named CAD layers. Layer `'0'` (ACI 7) is added automatically when omitted. */
  layers?: readonly CadLayerData[]
  /** Named dimension styles. The built-in Standard style is always available. */
  dimensionStyles?: readonly CadDimensionStyleData[]
  /** Style applied by dimension creation tools. Defaults to Standard. */
  activeDimensionStyleId?: string
  /** Initial named block definitions, stored in block-local coordinates. */
  blocks?: readonly CadBlockDefinition[]
  /** Initial groups. Every member is selected, hovered, and dragged as one unit. */
  groups?: readonly CadGroupInput[]
  /** Block instances inserted after `entities` and `blocks` are prepared. */
  blockInstances?: readonly CadBlockInstanceInput[]
  /** CSS background color. Defaults to `#ffffff`. */
  background?: string
  /**
   * Automatically flips entity stroke/fill colors that are too close to the
   * background. Defaults to `false`; pass `true` to enable it, or an object to
   * enable it with another reference color and/or contrast threshold.
   */
  autoInvertColor?: CadAutoInvertColor
  defaultStyle?: Partial<CadStyle>
  lineWeightSettings?: Partial<CadLineWeightSettings>
  viewport?: Partial<CadViewport>
  /** Canvas-level styles for hovered, selected, and dragged entities. */
  stateStyles?: CadStateStyles
  /** Set to `false` to turn off all pointer interactions, or tune individual features. */
  interaction?: CadInteractionConfig
  /** Initial object-snap and persistent-ortho state. Both default to off. */
  drafting?: CadDraftingOptions
  /**
   * Pointer selection mode. `single` (default) replaces the selection on each
   * pick; `multiple` adds newly picked entities (clicked or boxed) to the
   * existing selection. Modifier clicks still toggle, `Alt` still subtracts.
   */
  selectionMode?: CadSelectionMode
  /** Whether clicking empty canvas clears the selection. Defaults to true. */
  clearSelectionOnBlankClick?: boolean
  /** Initial event handlers; equivalent to calling `canvas.on(...)` for each entry. */
  on?: CadCanvasEventHandlers
  /** Extra buttons appended after the built-in entity context menu. Nested `children` create submenus. */
  contextMenuButtons?: readonly CadContextMenuButton[]
  /** Actions with an optional keyboard shortcut and/or entity context-menu item. */
  actions?: readonly CadActionConfig[]
  /**
   * Optional custom entity renderer. Return nodes to replace an entity's
   * built-in view, or `null`/`undefined` to use the default view.
   */
  entityRenderer?: CadEntityRenderer
}

/** Version 1 of the portable CAD document format. */
export interface CadDocument {
  format: 'cad-canvas'
  version: 1
  canvasId: string
  properties: CadDocumentProperties
  layers: CadLayerOutputData[]
  dimensionStyles?: CadDimensionStyleData[]
  activeDimensionStyleId?: string
  blocks: CadBlockDefinition[]
  blockInstances: CadDocumentBlockInstance[]
  entities: CadEntityData[]
}

/* Backwards-compatible names for the plain-data model. */
export type CadEntityBase = CadEntityDataBase
export type CadLineEntity = CadLineData
export type CadPolylineEntity = CadPolylineData
export type CadSplineEntity = CadSplineData
export type CadCircleEntity = CadCircleData
export type CadArcEntity = CadArcData
export type CadEllipseEntity = CadEllipseData
export type CadMTextEntity = CadMTextData
export type CadDimensionEntity = CadDimensionData
