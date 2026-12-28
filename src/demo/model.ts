import { demoLayers } from '../demo-data'
import {
  rgbToHex,
  resolveCadColor,
  type CadColorInput,
  type CadEntity,
  type CadEntityType,
  type CadStyle,
} from '../index'

export const FIT_PADDING = 50

export type TransformAction = 'translate' | 'rotate' | 'scale' | 'mirror'
export type StylePresetId = 'neon' | 'blueprint' | 'contrast'

export interface TransformTarget {
  layerId: string
  id: string
  label: string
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
  label: string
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
  { id: 'neon', label: '工程图', palette: null },
  {
    id: 'blueprint',
    label: '蓝图',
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
    label: '高对比',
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

export function demoLayerLabel(layerName: string): string {
  return demoLayers.find((layer) => layer.id === layerName)?.label ?? layerName
}

export function layerMetaText(
  layerName: string,
  entityCount: number,
  blockInstanceCount: number,
): string {
  if (layerName === 'blocks') {
    return `Block ×${blockInstanceCount} · 插入 / 分解`
  }
  return (
    demoLayers.find((layer) => layer.id === layerName)?.meta ??
    `${entityCount} 个图元`
  )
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

export function getEntityLabel(entity: CadEntity, fallback: string): string {
  const name = entity.properties?.name
  if (typeof name === 'string' && name.trim() !== '') return name
  if (entity.blockName) return `${entity.blockName} · 块成员`
  return fallback
}

export function entityStatus(entity: CadEntity, detail: string): string {
  return `${entityClassNames[entity.type]} · ${detail}`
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

export function layerColorCycle(
  layerName: string,
  color: CadColorInput,
): readonly CadColorInput[] {
  return (
    demoLayers.find((layer) => layer.id === layerName)?.colorCycle ?? [
      color,
      1,
      4,
      7,
    ]
  )
}

export function layerColorHex(color: CadColorInput): string {
  return rgbToHex(resolveCadColor(color))
}

export function formatLayerColor(color: CadColorInput): string {
  const resolved = resolveCadColor(color)
  if (typeof resolved === 'number') {
    if (resolved === 0) return 'ByBlock'
    if (resolved === 256) return 'ByLayer'
    return `ACI ${resolved}`
  }
  return rgbToHex(resolved)
}
