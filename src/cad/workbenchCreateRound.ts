import type { CadEntityInput, CadPoint } from './types'
import { createCadArcMode, type CadArcMode } from './workbenchCreateArcModes'
import {
  createCadCircleMode,
  type CadCircleMode,
  type CadCircleTangentTarget,
} from './workbenchCreateCircleModes'
import {
  createCadToolEntity,
  type CadCreateTool,
  type CadDimensionCreateMode,
} from './workbenchCreateGeometry'

export type CadCreateMode = CadArcMode | CadCircleMode | 'three-point'
type Prompt = readonly [string, string]
type Steps = {
  prompts: readonly Prompt[]
  numeric?: Prompt
  tangency?: boolean
}
const center = ['指定圆心', 'Pick the center'] as const
const start = ['指定圆弧起点', 'Pick the arc start'] as const
const end = ['指定圆弧终点', 'Pick the arc end'] as const
const angle = [
  '圆弧角度（度，正值逆时针）',
  'Arc angle (degrees; positive counterclockwise)',
] as const
const length = [
  '弦长（正值短弧，负值长弧）',
  'Chord length (positive minor, negative major)',
] as const
const tangent1 = [
  '选择第一个相切对象',
  'Select the first tangent object',
] as const
const tangent2 = [
  '选择第二个相切对象',
  'Select the second tangent object',
] as const
const circleSteps: Partial<Record<CadCircleMode, Steps>> = {
  'center-diameter': {
    prompts: [
      center,
      ['指定直径距离的点', 'Pick a point at the diameter distance'],
    ],
  },
  'two-point': {
    prompts: [
      ['指定直径第一端点', 'Pick the first diameter endpoint'],
      ['指定直径第二端点', 'Pick the second diameter endpoint'],
    ],
  },
  'three-point': {
    prompts: [
      ['指定第一个圆周点', 'Pick the first point on the circle'],
      ['指定第二个圆周点', 'Pick the second point on the circle'],
      ['指定第三个圆周点', 'Pick the third point on the circle'],
    ],
  },
  'tangent-radius': {
    prompts: [tangent1, tangent2],
    numeric: ['圆半径（大于零）', 'Circle radius (greater than zero)'],
    tangency: true,
  },
  'three-tangent': {
    prompts: [
      tangent1,
      tangent2,
      ['选择第三个相切对象', 'Select the third tangent object'],
    ],
    tangency: true,
  },
}
const arcSteps: Record<CadArcMode, Steps> = {
  'start-center-end': { prompts: [start, center, end] },
  'start-center-angle': { prompts: [start, center], numeric: angle },
  'start-center-length': { prompts: [start, center], numeric: length },
  'start-end-angle': { prompts: [start, end], numeric: angle },
  'start-end-direction': {
    prompts: [
      start,
      end,
      ['指定起点切线方向上的点', 'Pick a point in the start tangent direction'],
    ],
  },
  'start-end-radius': {
    prompts: [start, end],
    numeric: [
      '圆弧半径（正值短弧，负值长弧）',
      'Arc radius (positive minor, negative major)',
    ],
  },
  'center-start-end': { prompts: [center, start, end] },
  'center-start-angle': { prompts: [center, start], numeric: angle },
  'center-start-length': { prompts: [center, start], numeric: length },
  continue: { prompts: [end] },
}

export function getCadRoundSteps(
  tool: CadCreateTool | undefined,
  mode: CadCreateMode | undefined,
): Steps | undefined {
  if (!mode) return
  if (tool === 'circle' && Object.hasOwn(circleSteps, mode))
    return circleSteps[mode as CadCircleMode]
  if (tool === 'arc' && Object.hasOwn(arcSteps, mode))
    return arcSteps[mode as CadArcMode]
}

export type CadArcContinuation = { point: CadPoint; direction: CadPoint }

export function buildCadCreateEntity(
  tool: CadCreateTool,
  mode: CadCreateMode | undefined,
  points: readonly CadPoint[],
  options: {
    text?: string
    textHeight?: number
    dimensionMode?: CadDimensionCreateMode
    value?: number
    targets?: readonly CadCircleTangentTarget[]
    continuation?: CadArcContinuation
  },
): CadEntityInput | undefined {
  if (tool === 'circle')
    return createCadCircleMode(
      (mode ?? 'center-radius') as CadCircleMode,
      points,
      options.value,
      options.targets,
    )
  if (tool === 'arc' && mode && mode !== 'three-point')
    return createCadArcMode(
      mode as CadArcMode,
      points,
      options.value,
      options.continuation,
    )
  return createCadToolEntity(tool, points, options)
}

export function describeCadArcSource(
  entity: CadEntityInput,
  reversed = false,
): CadArcContinuation | undefined {
  if (entity.type === 'arc' && 'center' in entity) {
    const radians =
      ((reversed ? entity.startAngle : entity.endAngle) * Math.PI) / 180
    const x = Math.cos(radians)
    const y = Math.sin(radians)
    return {
      point: [
        entity.center[0] + x * entity.radius,
        entity.center[1] + y * entity.radius,
      ],
      direction: reversed ? [y, -x] : [-y, x],
    }
  }
  const edge =
    entity.type === 'line' && 'start' in entity
      ? ([entity.start, entity.end] as const)
      : entity.type === 'polyline' && 'points' in entity && !entity.closed
        ? ([entity.points.at(-2), entity.points.at(-1)] as const)
        : undefined
  const [from, to] = edge ?? []
  if (from && to)
    return { point: to, direction: [to[0] - from[0], to[1] - from[1]] }
}
