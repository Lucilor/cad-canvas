import { CadEntityError } from './errors'
import {
  CAD_COLOR_CONTRAST_THRESHOLD,
  parseCadColor,
  parseCssColor,
  type CadRgbColor,
} from './color'
import { createCadUuid } from './ids'
import {
  cloneInteractionConfig,
  DEFAULT_INTERACTION,
  readInteractionObject,
} from './interactionConfig'
import { cloneCadProperties, cloneOptionalCadProperties } from './json'
import { parseCadLineType, parseCadLineWeight } from './lineStyle'
import type {
  CadDimensionArrow,
  CadDimensionArrowType,
  CadDimensionData,
  CadDimensionDataBase,
  CadDimensionTextStyle,
  CadDimensionType,
  CadAutoInvertColor,
  CadAutoInvertColorOptions,
  CadEntityData,
  CadEntityDataBase,
  CadEntityType,
  CadInteractionOptions,
  CadLineCap,
  CadLineJoin,
  CadMTextAlign,
  CadPoint,
  CadSelectionMode,
  CadStateStyle,
  CadStateStyles,
  CadStyle,
} from './types'

type Fail = (reason: string) => never

const ENTITY_TYPES = [
  'line',
  'polyline',
  'spline',
  'circle',
  'arc',
  'ellipse',
  'mtext',
  'dimension',
] as const
const DIMENSION_TYPES: readonly CadDimensionType[] = [
  'linear',
  'aligned',
  'angular',
]
const DIMENSION_ARROW_TYPES: readonly CadDimensionArrowType[] = [
  'closed',
  'open',
  'tick',
]
const MTEXT_ALIGNS: readonly CadMTextAlign[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
]
const LINE_CAPS: readonly CadLineCap[] = ['butt', 'round', 'square']
const LINE_JOINS: readonly CadLineJoin[] = ['miter', 'round', 'bevel']
const ENTITY_BASE_FIELDS = [
  'id',
  'type',
  'properties',
  'groupId',
  'blockInstanceId',
  'blockName',
  'layer',
  'color',
  'lineType',
  'lineWeight',
  'visible',
  'interaction',
  'style',
  'hoverStyle',
  'selectedStyle',
  'draggingStyle',
] as const
const ENTITY_GEOMETRY_FIELDS: Record<CadEntityType, readonly string[]> = {
  line: ['start', 'end'],
  polyline: ['points', 'closed'],
  spline: ['points', 'closed'],
  circle: ['center', 'radius'],
  arc: ['center', 'radius', 'startAngle', 'endAngle'],
  ellipse: ['center', 'radiusX', 'radiusY', 'rotation'],
  mtext: [
    'position',
    'text',
    'height',
    'width',
    'rotation',
    'align',
    'fontFamily',
    'lineHeight',
  ],
  dimension: [
    'dimensionType',
    'start',
    'end',
    'center',
    'dimensionLinePoint',
    'axis',
    'radius',
    'rotation',
    'textOverride',
    'arrow',
    'extensionLineOffset',
    'extensionLineOvershoot',
    'textOffset',
    'textPosition',
    'dimensionLineStyle',
    'extensionLineStyle',
    'arrowStyle',
    'textStyle',
  ],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isEntityType(value: unknown): value is CadEntityType {
  return (
    typeof value === 'string' &&
    (ENTITY_TYPES as readonly string[]).includes(value)
  )
}

function readFiniteNumber(value: unknown, fail: Fail, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fail(`${field} must be a finite number`)
  }
  return value
}

function readPositiveNumber(value: unknown, fail: Fail, field: string): number {
  const number = readFiniteNumber(value, fail, field)
  if (number <= 0) return fail(`${field} must be greater than 0`)
  return number
}

function readPoint(value: unknown, fail: Fail, field: string): CadPoint {
  if (!Array.isArray(value) || value.length !== 2) {
    return fail(`${field} must be an [x, y] tuple`)
  }
  return [
    readFiniteNumber(value[0], fail, `${field}[0]`),
    readFiniteNumber(value[1], fail, `${field}[1]`),
  ]
}

function readColor(value: unknown, fail: Fail, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    return fail(`${field} must be a non-empty string`)
  }
  return value
}

function readStyle(
  input: Record<string, unknown>,
  fail: Fail,
  prefix = 'style',
): CadStyle {
  const style: CadStyle = {}

  if (input.stroke !== undefined) {
    style.stroke = readColor(input.stroke, fail, `${prefix}.stroke`)
  }
  if (input.fill !== undefined) {
    style.fill = readColor(input.fill, fail, `${prefix}.fill`)
  }
  if (input.strokeWidth !== undefined) {
    style.strokeWidth = readPositiveNumber(
      input.strokeWidth,
      fail,
      `${prefix}.strokeWidth`,
    )
  }
  if (input.lineCap !== undefined) {
    if (!(LINE_CAPS as readonly unknown[]).includes(input.lineCap)) {
      return fail(`${prefix}.lineCap must be one of ${LINE_CAPS.join(', ')}`)
    }
    style.lineCap = input.lineCap as CadLineCap
  }
  if (input.lineJoin !== undefined) {
    if (!(LINE_JOINS as readonly unknown[]).includes(input.lineJoin)) {
      return fail(`${prefix}.lineJoin must be one of ${LINE_JOINS.join(', ')}`)
    }
    style.lineJoin = input.lineJoin as CadLineJoin
  }
  if (input.opacity !== undefined) {
    const opacity = readFiniteNumber(input.opacity, fail, `${prefix}.opacity`)
    if (opacity < 0 || opacity > 1) {
      return fail(`${prefix}.opacity must be between 0 and 1`)
    }
    style.opacity = opacity
  }

  return style
}

function readOptionalStyle(
  value: unknown,
  fail: Fail,
  label: string,
): CadStyle | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) return fail(`${label} must be an object`)
  return readStyle(value, fail, label)
}

function readOptionalStateStyle(
  value: unknown,
  fail: Fail,
  label: string,
): CadStateStyle | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) return fail(`${label} must be an object`)
  const style: CadStateStyle = readStyle(value, fail, label)
  if (value.color !== undefined) {
    style.color = readColor(value.color, fail, `${label}.color`)
  }
  return style
}

function readNonNegativeNumber(
  value: unknown,
  fail: Fail,
  field: string,
): number {
  const number = readFiniteNumber(value, fail, field)
  if (number < 0) return fail(`${field} must be greater than or equal to 0`)
  return number
}

function readDimensionArrow(
  value: unknown,
  fail: Fail,
): CadDimensionArrow | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) return fail('arrow must be an object')
  for (const key of Reflect.ownKeys(value)) {
    if (key !== 'type' && key !== 'size') {
      return fail(`unknown field arrow.${String(key)}`)
    }
  }
  const arrow: CadDimensionArrow = {}
  if (value.type !== undefined) {
    if (
      typeof value.type !== 'string' ||
      !DIMENSION_ARROW_TYPES.includes(value.type as CadDimensionArrowType)
    ) {
      return fail(
        `arrow.type must be one of ${DIMENSION_ARROW_TYPES.join(', ')}`,
      )
    }
    arrow.type = value.type as CadDimensionArrowType
  }
  if (value.size !== undefined) {
    arrow.size = readPositiveNumber(value.size, fail, 'arrow.size')
  }
  return arrow
}

function readDimensionTextStyle(
  value: unknown,
  fail: Fail,
): CadDimensionTextStyle | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) return fail('textStyle must be an object')
  const knownStyleFields = [
    'stroke',
    'fill',
    'strokeWidth',
    'lineCap',
    'lineJoin',
    'opacity',
  ]
  const textOnlyFields = ['height', 'fontFamily', 'lineHeight', 'rotation']
  for (const key of Reflect.ownKeys(value)) {
    if (
      typeof key !== 'string' ||
      (!knownStyleFields.includes(key) && !textOnlyFields.includes(key))
    ) {
      return fail(`unknown field textStyle.${String(key)}`)
    }
  }
  const style: CadDimensionTextStyle = readStyle(value, fail, 'textStyle')
  if (value.height !== undefined) {
    style.height = readPositiveNumber(value.height, fail, 'textStyle.height')
  }
  if (value.fontFamily !== undefined) {
    if (
      typeof value.fontFamily !== 'string' ||
      value.fontFamily.trim() === ''
    ) {
      return fail('textStyle.fontFamily must be a non-empty string')
    }
    style.fontFamily = value.fontFamily
  }
  if (value.lineHeight !== undefined) {
    style.lineHeight = readPositiveNumber(
      value.lineHeight,
      fail,
      'textStyle.lineHeight',
    )
  }
  if (value.rotation !== undefined) {
    style.rotation = readFiniteNumber(
      value.rotation,
      fail,
      'textStyle.rotation',
    )
  }
  return style
}

function readDimensionFields(
  input: Record<string, unknown>,
  base: CadEntityDataBase,
  fail: Fail,
): CadDimensionData {
  const dimensionType = input.dimensionType
  if (
    typeof dimensionType !== 'string' ||
    !DIMENSION_TYPES.includes(dimensionType as CadDimensionType)
  ) {
    return fail(`dimensionType must be one of ${DIMENSION_TYPES.join(', ')}`)
  }
  const commonFields = [
    ...ENTITY_BASE_FIELDS,
    'dimensionType',
    'textOverride',
    'arrow',
    'extensionLineOffset',
    'extensionLineOvershoot',
    'textOffset',
    'textPosition',
    'dimensionLineStyle',
    'extensionLineStyle',
    'arrowStyle',
    'textStyle',
  ]
  const geometryFields =
    dimensionType === 'angular'
      ? ['center', 'start', 'end', 'radius']
      : dimensionType === 'linear'
        ? ['start', 'end', 'dimensionLinePoint', 'axis', 'rotation']
        : ['start', 'end', 'dimensionLinePoint']
  const allowedFields = [...commonFields, ...geometryFields]
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== 'string' || !allowedFields.includes(key)) {
      return fail(
        `field ${String(key)} is not valid for ${dimensionType} dimension`,
      )
    }
  }
  const common: CadDimensionDataBase = {
    ...base,
    type: 'dimension',
  }
  if (input.textOverride !== undefined) {
    if (
      typeof input.textOverride !== 'string' ||
      input.textOverride.includes('\0')
    ) {
      return fail('textOverride must be a string without null characters')
    }
    common.textOverride = input.textOverride
  }
  const arrow = readDimensionArrow(input.arrow, fail)
  if (arrow !== undefined) common.arrow = arrow
  if (input.extensionLineOffset !== undefined) {
    common.extensionLineOffset = readNonNegativeNumber(
      input.extensionLineOffset,
      fail,
      'extensionLineOffset',
    )
  }
  if (input.extensionLineOvershoot !== undefined) {
    common.extensionLineOvershoot = readNonNegativeNumber(
      input.extensionLineOvershoot,
      fail,
      'extensionLineOvershoot',
    )
  }
  if (input.textOffset !== undefined) {
    common.textOffset = readFiniteNumber(input.textOffset, fail, 'textOffset')
  }
  if (input.textPosition !== undefined) {
    common.textPosition = readPoint(input.textPosition, fail, 'textPosition')
  }
  for (const key of [
    'dimensionLineStyle',
    'extensionLineStyle',
    'arrowStyle',
  ] as const) {
    const style = readOptionalStyle(input[key], fail, key)
    if (style !== undefined) common[key] = style
  }
  const textStyle = readDimensionTextStyle(input.textStyle, fail)
  if (textStyle !== undefined) common.textStyle = textStyle

  switch (dimensionType) {
    case 'linear':
      if (input.axis !== 'horizontal' && input.axis !== 'vertical') {
        return fail('axis must be horizontal or vertical')
      }
      return {
        ...common,
        dimensionType: 'linear',
        start: readPoint(input.start, fail, 'start'),
        end: readPoint(input.end, fail, 'end'),
        dimensionLinePoint: readPoint(
          input.dimensionLinePoint,
          fail,
          'dimensionLinePoint',
        ),
        axis: input.axis,
        ...(input.rotation === undefined
          ? {}
          : {
              rotation: readFiniteNumber(input.rotation, fail, 'rotation'),
            }),
      }
    case 'aligned':
      return {
        ...common,
        dimensionType: 'aligned',
        start: readPoint(input.start, fail, 'start'),
        end: readPoint(input.end, fail, 'end'),
        dimensionLinePoint: readPoint(
          input.dimensionLinePoint,
          fail,
          'dimensionLinePoint',
        ),
      }
    case 'angular':
      return {
        ...common,
        dimensionType: 'angular',
        center: readPoint(input.center, fail, 'center'),
        start: readPoint(input.start, fail, 'start'),
        end: readPoint(input.end, fail, 'end'),
        radius: readPositiveNumber(input.radius, fail, 'radius'),
      }
  }
  return fail('dimensionType is invalid')
}

export function validateDefaultStyle(value: unknown): Partial<CadStyle> {
  if (value === undefined) return {}
  if (!isRecord(value)) {
    throw new TypeError('Invalid CadCanvas defaultStyle: expected an object')
  }
  return readStyle(value, (reason) => {
    throw new TypeError(`Invalid CadCanvas defaultStyle: ${reason}`)
  })
}

export function validateStateStyles(value: unknown): CadStateStyles {
  if (value === undefined) return {}
  if (!isRecord(value)) {
    throw new TypeError('Invalid CadCanvas stateStyles: expected an object')
  }
  const stateStyles: CadStateStyles = {}
  const fail: Fail = (reason) => {
    throw new TypeError(`Invalid CadCanvas stateStyles: ${reason}`)
  }

  for (const key of ['hover', 'selected', 'dragging'] as const) {
    const style = readOptionalStateStyle(value[key], fail, key)
    if (style !== undefined) stateStyles[key] = style
  }
  return stateStyles
}

export function validateInteractionOptions(
  value: unknown,
): Required<CadInteractionOptions> {
  if (value === undefined || value === true) return { ...DEFAULT_INTERACTION }
  if (value === false) {
    return {
      ...DEFAULT_INTERACTION,
      hover: false,
      click: false,
      doubleClick: false,
      drag: false,
      contextMenu: false,
      boxSelect: false,
      pan: false,
      zoom: false,
    }
  }
  const partial = readInteractionObject(
    value,
    (reason) => {
      throw new TypeError(`Invalid CadCanvas interaction: ${reason}`)
    },
    (key, reason) => {
      throw new TypeError(`Invalid CadCanvas interaction.${key}: ${reason}`)
    },
  )
  return { ...DEFAULT_INTERACTION, ...partial }
}

/** Validates a canvas selection mode; only `single` and `multiple` are accepted. */
export function validateSelectionMode(value: unknown): CadSelectionMode {
  if (value === 'single' || value === 'multiple') return value
  throw new TypeError('CadCanvas selectionMode must be "single" or "multiple"')
}

export interface ValidatedAutoInvertColor {
  option: CadAutoInvertColor
  referenceRgb: CadRgbColor | undefined
  threshold: number
}

/**
 * Validates the boolean/detailed autoInvertColor option. It is disabled by
 * default; an omitted reference color falls back to `fallbackReferenceRgb`
 * (the canvas background) when enabled.
 */
export function validateAutoInvertColor(
  value: unknown,
  fallbackReferenceRgb: CadRgbColor | undefined,
): ValidatedAutoInvertColor {
  if (value === undefined || value === false) {
    return {
      option: false,
      referenceRgb: undefined,
      threshold: CAD_COLOR_CONTRAST_THRESHOLD,
    }
  }
  if (value === true) {
    return {
      option: true,
      referenceRgb: fallbackReferenceRgb,
      threshold: CAD_COLOR_CONTRAST_THRESHOLD,
    }
  }
  if (!isRecord(value)) {
    throw new TypeError(
      'Invalid CadCanvas autoInvertColor: expected a boolean or an object',
    )
  }

  const option: CadAutoInvertColorOptions = {}
  let referenceRgb = fallbackReferenceRgb
  if (value.referenceColor !== undefined) {
    if (
      typeof value.referenceColor !== 'string' ||
      value.referenceColor.trim() === ''
    ) {
      throw new TypeError(
        'Invalid CadCanvas autoInvertColor.referenceColor: expected a non-empty CSS color string',
      )
    }
    const parsed = parseCssColor(value.referenceColor)
    if (parsed === undefined) {
      throw new TypeError(
        'Invalid CadCanvas autoInvertColor.referenceColor: expected an opaque CSS color',
      )
    }
    referenceRgb = parsed
    option.referenceColor = value.referenceColor.trim()
  }

  let threshold = CAD_COLOR_CONTRAST_THRESHOLD
  if (value.threshold !== undefined) {
    if (
      typeof value.threshold !== 'number' ||
      !Number.isFinite(value.threshold) ||
      value.threshold < 1
    ) {
      throw new TypeError(
        'Invalid CadCanvas autoInvertColor.threshold: expected a finite number >= 1',
      )
    }
    threshold = value.threshold
    option.threshold = threshold
  }

  return { option, referenceRgb, threshold }
}

export function validateEntity(
  input: unknown,
  seen?: Set<string>,
): CadEntityData {
  if (!isRecord(input)) {
    throw new CadEntityError('<unknown>', 'entity must be an object')
  }

  let id: string
  if (input.id === undefined) {
    id = createCadUuid(seen)
  } else {
    if (typeof input.id !== 'string' || input.id.trim() === '') {
      throw new CadEntityError('<unknown>', 'id must be a non-empty string')
    }
    // Compatibility: older drawings and user code use arbitrary non-empty
    // entity ids. UUIDs are generated for new identities, not required here.
    id = input.id
  }
  const fail: Fail = (reason) => {
    throw new CadEntityError(id, reason)
  }

  if (seen?.has(id)) return fail(`duplicate entity id "${id}"`)

  if (!isEntityType(input.type)) {
    return fail(`type must be one of ${ENTITY_TYPES.join(', ')}`)
  }

  // Custom metadata belongs in `properties`; misplaced built-in-looking keys
  // must not disappear silently during validation.
  const allowedFields: readonly string[] = [
    ...ENTITY_BASE_FIELDS,
    ...ENTITY_GEOMETRY_FIELDS[input.type],
  ]
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key === 'symbol' || !allowedFields.includes(key)) {
      return fail(`unknown field ${String(key)}`)
    }
  }

  const base: CadEntityDataBase = { id }
  if (input.properties !== undefined) {
    try {
      base.properties = cloneCadProperties(
        input.properties,
        'entity properties',
      )
    } catch (error) {
      return fail(
        error instanceof Error ? error.message : 'properties is invalid',
      )
    }
  }

  for (const key of ['groupId', 'blockInstanceId', 'blockName'] as const) {
    if (input[key] === undefined) continue
    if (typeof input[key] !== 'string' || input[key].trim() === '') {
      return fail(`${key} must be a non-empty string`)
    }
    base[key] = input[key]
  }
  if ((base.blockInstanceId === undefined) !== (base.blockName === undefined)) {
    return fail('blockInstanceId and blockName must be provided together')
  }

  if (input.layer !== undefined) {
    if (typeof input.layer !== 'string' || input.layer.trim() === '') {
      return fail('layer must be a non-empty string')
    }
    base.layer = input.layer.trim()
  }

  if (input.color !== undefined) {
    try {
      base.color = parseCadColor(input.color, 'color')
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'color is invalid')
    }
  }
  if (input.lineType !== undefined) {
    try {
      base.lineType = parseCadLineType(input.lineType)
    } catch (error) {
      return fail(
        error instanceof Error ? error.message : 'lineType is invalid',
      )
    }
  }
  if (input.lineWeight !== undefined) {
    try {
      base.lineWeight = parseCadLineWeight(input.lineWeight)
    } catch (error) {
      return fail(
        error instanceof Error ? error.message : 'lineWeight is invalid',
      )
    }
  }

  if (input.visible !== undefined) {
    if (typeof input.visible !== 'boolean') {
      return fail('visible must be a boolean')
    }
    base.visible = input.visible
  }

  if (input.interaction !== undefined) {
    if (typeof input.interaction === 'boolean') {
      base.interaction = input.interaction
    } else {
      base.interaction = readInteractionObject(
        input.interaction,
        (reason) => fail(`interaction: ${reason}`),
        (key, reason) => fail(`interaction.${key}: ${reason}`),
      )
    }
  }

  const style = readOptionalStyle(input.style, fail, 'style')
  if (style !== undefined) base.style = style
  for (const key of ['hoverStyle', 'selectedStyle', 'draggingStyle'] as const) {
    const stateStyle = readOptionalStyle(input[key], fail, key)
    if (stateStyle !== undefined) base[key] = stateStyle
  }

  let entity: CadEntityData

  switch (input.type) {
    case 'line':
      entity = {
        ...base,
        type: 'line',
        start: readPoint(input.start, fail, 'start'),
        end: readPoint(input.end, fail, 'end'),
      }
      break
    case 'polyline': {
      if (!Array.isArray(input.points) || input.points.length < 2) {
        return fail('points must contain at least two [x, y] points')
      }
      const points = input.points.map((point, index) =>
        readPoint(point, fail, `points[${index}]`),
      )
      let closed: boolean | undefined
      if (input.closed !== undefined) {
        if (typeof input.closed !== 'boolean') {
          return fail('closed must be a boolean')
        }
        closed = input.closed
      }
      entity = {
        ...base,
        type: 'polyline',
        points,
        ...(closed === undefined ? {} : { closed }),
      }
      break
    }
    case 'spline': {
      if (!Array.isArray(input.points) || input.points.length < 2) {
        return fail('points must contain at least two [x, y] points')
      }
      const points = input.points.map((point, index) =>
        readPoint(point, fail, `points[${index}]`),
      )
      let closed: boolean | undefined
      if (input.closed !== undefined) {
        if (typeof input.closed !== 'boolean') {
          return fail('closed must be a boolean')
        }
        closed = input.closed
      }
      entity = {
        ...base,
        type: 'spline',
        points,
        ...(closed === undefined ? {} : { closed }),
      }
      break
    }
    case 'circle':
      entity = {
        ...base,
        type: 'circle',
        center: readPoint(input.center, fail, 'center'),
        radius: readPositiveNumber(input.radius, fail, 'radius'),
      }
      break
    case 'arc':
      entity = {
        ...base,
        type: 'arc',
        center: readPoint(input.center, fail, 'center'),
        radius: readPositiveNumber(input.radius, fail, 'radius'),
        startAngle: readFiniteNumber(input.startAngle, fail, 'startAngle'),
        endAngle: readFiniteNumber(input.endAngle, fail, 'endAngle'),
      }
      break
    case 'ellipse': {
      let rotation: number | undefined
      if (input.rotation !== undefined) {
        rotation = readFiniteNumber(input.rotation, fail, 'rotation')
      }
      entity = {
        ...base,
        type: 'ellipse',
        center: readPoint(input.center, fail, 'center'),
        radiusX: readPositiveNumber(input.radiusX, fail, 'radiusX'),
        radiusY: readPositiveNumber(input.radiusY, fail, 'radiusY'),
        ...(rotation === undefined ? {} : { rotation }),
      }
      break
    }
    case 'mtext': {
      if (typeof input.text !== 'string' || input.text.includes('\0')) {
        return fail('text must be a string without null characters')
      }
      if (input.text.trim() === '') {
        console.warn(`[CadCanvas] MTEXT entity "${id}" has empty text`)
      }
      let align: CadMTextAlign | undefined
      if (input.align !== undefined) {
        if (
          typeof input.align !== 'string' ||
          !(MTEXT_ALIGNS as readonly string[]).includes(input.align)
        ) {
          return fail(`align must be one of ${MTEXT_ALIGNS.join(', ')}`)
        }
        align = input.align as CadMTextAlign
      }
      let fontFamily: string | undefined
      if (input.fontFamily !== undefined) {
        if (
          typeof input.fontFamily !== 'string' ||
          input.fontFamily.trim() === ''
        ) {
          return fail('fontFamily must be a non-empty string')
        }
        fontFamily = input.fontFamily
      }
      entity = {
        ...base,
        type: 'mtext',
        position: readPoint(input.position, fail, 'position'),
        text: input.text,
        height: readPositiveNumber(input.height, fail, 'height'),
        ...(input.width === undefined
          ? {}
          : { width: readPositiveNumber(input.width, fail, 'width') }),
        ...(input.rotation === undefined
          ? {}
          : {
              rotation: readFiniteNumber(input.rotation, fail, 'rotation'),
            }),
        ...(align === undefined ? {} : { align }),
        ...(fontFamily === undefined ? {} : { fontFamily }),
        ...(input.lineHeight === undefined
          ? {}
          : {
              lineHeight: readPositiveNumber(
                input.lineHeight,
                fail,
                'lineHeight',
              ),
            }),
      }
      break
    }
    case 'dimension':
      entity = readDimensionFields(input, base, fail)
      break
  }

  seen?.add(id)
  return entity
}

export function validateEntities(input: unknown): CadEntityData[] {
  if (!Array.isArray(input)) {
    throw new TypeError('Invalid CadCanvas entities: expected an array')
  }
  const seen = new Set<string>()
  return input.map((entity) => validateEntity(entity, seen))
}

/** Returns a deep copy so callers cannot mutate CadCanvas state by reference. */
export function cloneCadEntity(entity: CadEntityData): CadEntityData {
  const base: CadEntityDataBase = { id: entity.id }
  const properties = cloneOptionalCadProperties(
    entity.properties,
    'entity properties',
  )
  if (properties !== undefined) base.properties = properties
  if (entity.groupId !== undefined) base.groupId = entity.groupId
  if (entity.blockInstanceId !== undefined) {
    base.blockInstanceId = entity.blockInstanceId
  }
  if (entity.blockName !== undefined) base.blockName = entity.blockName
  if (entity.layer !== undefined) base.layer = entity.layer
  if (entity.color !== undefined) base.color = parseCadColor(entity.color)
  if (entity.lineType !== undefined) base.lineType = entity.lineType
  if (entity.lineWeight !== undefined) base.lineWeight = entity.lineWeight
  if (entity.visible !== undefined) base.visible = entity.visible
  if (entity.style !== undefined) base.style = { ...entity.style }
  if (entity.interaction !== undefined) {
    base.interaction = cloneInteractionConfig(entity.interaction)
  }
  if (entity.hoverStyle !== undefined)
    base.hoverStyle = { ...entity.hoverStyle }
  if (entity.selectedStyle !== undefined) {
    base.selectedStyle = { ...entity.selectedStyle }
  }
  if (entity.draggingStyle !== undefined) {
    base.draggingStyle = { ...entity.draggingStyle }
  }

  switch (entity.type) {
    case 'line':
      return {
        ...base,
        type: 'line',
        start: [entity.start[0], entity.start[1]],
        end: [entity.end[0], entity.end[1]],
      }
    case 'polyline':
      return {
        ...base,
        type: 'polyline',
        points: entity.points.map(([x, y]) => [x, y]),
        ...(entity.closed === undefined ? {} : { closed: entity.closed }),
      }
    case 'spline':
      return {
        ...base,
        type: 'spline',
        points: entity.points.map(([x, y]) => [x, y]),
        ...(entity.closed === undefined ? {} : { closed: entity.closed }),
      }
    case 'circle':
      return {
        ...base,
        type: 'circle',
        center: [entity.center[0], entity.center[1]],
        radius: entity.radius,
      }
    case 'arc':
      return {
        ...base,
        type: 'arc',
        center: [entity.center[0], entity.center[1]],
        radius: entity.radius,
        startAngle: entity.startAngle,
        endAngle: entity.endAngle,
      }
    case 'ellipse':
      return {
        ...base,
        type: 'ellipse',
        center: [entity.center[0], entity.center[1]],
        radiusX: entity.radiusX,
        radiusY: entity.radiusY,
        ...(entity.rotation === undefined ? {} : { rotation: entity.rotation }),
      }
    case 'mtext':
      return {
        ...base,
        type: 'mtext',
        position: [entity.position[0], entity.position[1]],
        text: entity.text,
        height: entity.height,
        ...(entity.width === undefined ? {} : { width: entity.width }),
        ...(entity.rotation === undefined ? {} : { rotation: entity.rotation }),
        ...(entity.align === undefined ? {} : { align: entity.align }),
        ...(entity.fontFamily === undefined
          ? {}
          : { fontFamily: entity.fontFamily }),
        ...(entity.lineHeight === undefined
          ? {}
          : { lineHeight: entity.lineHeight }),
      }
    case 'dimension': {
      const common: CadDimensionDataBase = {
        ...base,
        type: 'dimension',
        ...(entity.textOverride === undefined
          ? {}
          : { textOverride: entity.textOverride }),
        ...(entity.arrow === undefined ? {} : { arrow: { ...entity.arrow } }),
        ...(entity.extensionLineOffset === undefined
          ? {}
          : { extensionLineOffset: entity.extensionLineOffset }),
        ...(entity.extensionLineOvershoot === undefined
          ? {}
          : { extensionLineOvershoot: entity.extensionLineOvershoot }),
        ...(entity.textOffset === undefined
          ? {}
          : { textOffset: entity.textOffset }),
        ...(entity.textPosition === undefined
          ? {}
          : { textPosition: [...entity.textPosition] }),
        ...(entity.dimensionLineStyle === undefined
          ? {}
          : { dimensionLineStyle: { ...entity.dimensionLineStyle } }),
        ...(entity.extensionLineStyle === undefined
          ? {}
          : { extensionLineStyle: { ...entity.extensionLineStyle } }),
        ...(entity.arrowStyle === undefined
          ? {}
          : { arrowStyle: { ...entity.arrowStyle } }),
        ...(entity.textStyle === undefined
          ? {}
          : { textStyle: { ...entity.textStyle } }),
      }
      if (entity.dimensionType === 'angular') {
        return {
          ...common,
          dimensionType: 'angular',
          start: [entity.start[0], entity.start[1]],
          end: [entity.end[0], entity.end[1]],
          center: [entity.center[0], entity.center[1]],
          radius: entity.radius,
        }
      }
      if (entity.dimensionType === 'linear') {
        return {
          ...common,
          dimensionType: 'linear',
          start: [entity.start[0], entity.start[1]],
          end: [entity.end[0], entity.end[1]],
          dimensionLinePoint: [
            entity.dimensionLinePoint[0],
            entity.dimensionLinePoint[1],
          ],
          axis: entity.axis,
          ...(entity.rotation === undefined
            ? {}
            : { rotation: entity.rotation }),
        }
      }
      return {
        ...common,
        dimensionType: 'aligned',
        start: [entity.start[0], entity.start[1]],
        end: [entity.end[0], entity.end[1]],
        dimensionLinePoint: [
          entity.dimensionLinePoint[0],
          entity.dimensionLinePoint[1],
        ],
      }
    }
  }
}
