import { demoLayers } from '../demo-data'
import {
  rgbToHex,
  resolveCadColor,
  type CadColorInput,
  type CadEntity,
  type CadEntityType,
  type CadSerializedColor,
  type CadStyle,
} from '../index'
import {
  entityCountLabel,
  formatDemoMessage,
  type DemoMessage,
} from './feedbackText'

export const FIT_PADDING = 50

export const demoCommonColors = [
  7,
  1,
  2,
  3,
  4,
  5,
  6,
  '#147ca5',
  '#238060',
  '#a16c0f',
  '#b53858',
  '#7858c7',
] as const satisfies readonly CadSerializedColor[]

export type TransformAction = 'translate' | 'rotate' | 'scale' | 'mirror'
export type StylePresetId = 'neon' | 'blueprint' | 'contrast'

export interface TransformTarget {
  layerId: string
  id: string
  label: DemoMessage
  entity: CadEntity
}

export interface TargetRegistry {
  targets: TransformTarget[]
  targetById: Map<string, TransformTarget>
  originalTargets: Map<string, CadEntity>
  initialStyles: Map<string, CadStyle>
  styleGroupById: Map<string, string>
}

export interface StylePalette {
  stroke: string
  fill: string
  deepFill?: string
}

export interface StylePreset {
  id: StylePresetId
  label: DemoMessage
  palette: Record<string, StylePalette> | null
}

export type DataFeedbackState = 'idle' | 'success' | 'error'

export interface DataFeedback {
  message: string
  state: DataFeedbackState
}

export const entityClassNames: Record<CadEntityType, string> = {
  line: 'CadLine',
  polyline: 'CadPolyline',
  spline: 'CadSpline',
  circle: 'CadCircle',
  arc: 'CadArc',
  ellipse: 'CadEllipse',
  mtext: 'CadMText',
  dimension: 'CadDimension',
}

export const stylePresets: readonly StylePreset[] = [
  { id: 'neon', label: ['工程图', 'Engineering'], palette: null },
  {
    id: 'blueprint',
    label: ['蓝图', 'Blueprint'],
    palette: {
      frame: { stroke: '#537597', fill: '' },
      flange: {
        stroke: '#1b78aa',
        fill: '#daeaf7',
        deepFill: '#f7f9fb',
      },
      annotations: { stroke: '#45617f', fill: '' },
      profile: { stroke: '#266c8b', fill: '#dbedf7' },
      ellipse: { stroke: '#7354b8', fill: '#ede8fa' },
      arcs: { stroke: '#a446a5', fill: '' },
      spline: { stroke: '#5365bd', fill: '#e3e8f8' },
      blocks: { stroke: '#3369ad', fill: '#e3e8f8' },
    },
  },
  {
    id: 'contrast',
    label: ['高对比', 'High contrast'],
    palette: {
      frame: { stroke: '#283548', fill: '' },
      flange: {
        stroke: '#10253e',
        fill: '#e0e9f2',
        deepFill: '#f7f9fb',
      },
      annotations: { stroke: '#253d59', fill: '' },
      profile: { stroke: '#1b6146', fill: '#e0efe7' },
      ellipse: { stroke: '#785009', fill: '#faedd7' },
      arcs: { stroke: '#972442', fill: '' },
      spline: { stroke: '#55329e', fill: '#ede5f8' },
      blocks: { stroke: '#7c590e', fill: '#faedd7' },
    },
  },
]

export function formatCoordinate(value: number): string {
  const rounded = Math.abs(value) < 0.05 ? 0 : value
  return rounded.toFixed(1)
}

export function formatSigned(value: number): string {
  const rounded = Math.abs(value) < 0.05 ? 0 : value
  return `${rounded >= 0 ? '+' : ''}${rounded.toFixed(1)}`
}

const englishLayerDetails: Readonly<
  Record<string, readonly [label: string, meta: string]>
> = {
  frame: ['Drawing frame', 'Polyline ×2 · Double-line border'],
  flange: ['Flange body', 'Circle ×9 · Outer circles, bore, and bolt holes'],
  annotations: [
    'Centerlines and dimensions',
    'Line ×2 · Dimension ×3 · Linear / Aligned / Angular',
  ],
  profile: ['Stepped profile', 'Polyline · Closed stepped section'],
  ellipse: ['Rotated ellipse', 'Ellipse · Rotated 28°'],
  arcs: ['Concentric arcs', 'Arc ×2 · 140° counterclockwise'],
  mtext: ['Multiline text', 'MText · Multiline Chinese text'],
  spline: ['Splines', 'Spline ×2 · Open / Closed samples'],
  blocks: ['Block instances', ''],
}

export function demoLayerLabel(layerName: string): DemoMessage {
  const layer = demoLayers.find((layer) => layer.id === layerName)
  if (!layer) return [layerName, layerName]
  return [layer.label, englishLayerDetails[layerName]?.[0] ?? layerName]
}

export function layerMetaText(
  layerName: string,
  entityCount: number,
  blockInstanceCount: number,
): DemoMessage {
  if (layerName === 'blocks') {
    return [
      `Block ×${blockInstanceCount} · 插入 / 分解`,
      `Block ×${blockInstanceCount} · Insert / Explode`,
    ]
  }
  const layer = demoLayers.find((layer) => layer.id === layerName)
  return [
    layer?.meta ?? `${entityCount} 个图元`,
    (layer && englishLayerDetails[layerName]?.[1]) ??
      entityCountLabel(entityCount),
  ]
}

export function isDisplayedLayer(
  layerName: string,
  entityCount: number,
): boolean {
  return (
    entityCount > 0 ||
    layerName !== '0' ||
    demoLayers.some((layer) => layer.id === layerName)
  )
}

export function getEntityLabel(
  entity: CadEntity,
  fallback: DemoMessage,
): DemoMessage {
  const name = entity.properties?.name
  if (typeof name === 'string' && name.trim() !== '') return [name, name]
  if (entity.blockName) {
    return [
      `${entity.blockName} · 块成员`,
      `${entity.blockName} · Block member`,
    ]
  }
  return fallback
}

export function entityStatus(
  entity: CadEntity,
  detail: DemoMessage,
): DemoMessage {
  return formatDemoMessage(
    (t) => `${entityClassNames[entity.type]} · ${t(...detail)}`,
  )
}

export function createRegistry(): TargetRegistry {
  return {
    targets: [],
    targetById: new Map(),
    originalTargets: new Map(),
    initialStyles: new Map(),
    styleGroupById: new Map(),
  }
}

export function syncTargetRegistry(
  registry: TargetRegistry,
  entities: readonly CadEntity[],
): void {
  const { originalTargets, initialStyles, styleGroupById } = registry
  registry.targets = entities.map((entity) => {
    if (!originalTargets.has(entity.id)) {
      originalTargets.set(entity.id, entity.clone())
    }
    if (!initialStyles.has(entity.id)) {
      initialStyles.set(entity.id, { ...entity.style })
    }
    if (!styleGroupById.has(entity.id)) {
      styleGroupById.set(entity.id, entity.layer)
    }
    return {
      layerId: entity.layer,
      id: entity.id,
      label: getEntityLabel(entity, demoLayerLabel(entity.layer)),
      entity,
    }
  })
  registry.targetById = new Map(
    registry.targets.map((target) => [target.id, target] as const),
  )
}

export function applyEntityStylePreset(
  registry: TargetRegistry,
  entity: CadEntity,
  presetId: StylePresetId,
): void {
  const initial = registry.initialStyles.get(entity.id)
  if (!initial) return
  const preset = stylePresets.find((item) => item.id === presetId)
  const palette =
    preset?.palette?.[registry.styleGroupById.get(entity.id) ?? '']
  if (!palette) {
    entity.style = { ...initial }
    return
  }

  const next: CadStyle = { ...initial, stroke: palette.stroke }
  if (initial.fill !== undefined && palette.fill !== '') {
    next.fill =
      initial.fill === '#071119' && palette.deepFill
        ? palette.deepFill
        : palette.fill
  }
  entity.style = next
}

export function layerColorHex(color: CadColorInput): string {
  return rgbToHex(resolveCadColor(color))
}
