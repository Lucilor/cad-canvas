import {
  CadArc,
  CadCircle,
  CadEllipse,
  CadLine,
  CadPolyline,
  type CadEntity,
} from './cad/entities'
import type { CadColorInput } from './cad/color'
import type { CadLayerData, CadStateStyles } from './cad/types'

export interface DemoLayer {
  id: string
  label: string
  meta: string
  color: string
  colorCycle: readonly CadColorInput[]
  entities: CadEntity[]
}

/** Canvas-level interaction styles; an entity can still override them per state. */
export const demoStateStyles: CadStateStyles = {
  hover: { stroke: '#d9f7ff', strokeWidth: 2.8, opacity: 1 },
  selected: { stroke: '#ffffff', strokeWidth: 3.2, opacity: 1 },
  dragging: { stroke: '#ffe08a', strokeWidth: 3.6, opacity: 1 },
}

const flangeCenter = [320, 365] as const
const boltCenters = [
  [485, 365],
  [402.5, 507.9],
  [237.5, 507.9],
  [155, 365],
  [237.5, 222.1],
  [402.5, 222.1],
] as const

/** A small mechanical drawing built only from CadEntity subclasses. */
export const demoLayers: DemoLayer[] = [
  {
    id: 'frame',
    label: '图纸边框',
    meta: 'Polyline ×2 · 双线图框',
    color: '#3a536b',
    colorCycle: ['#3a536b', 9, 5, 1],
    entities: [
      new CadPolyline({
        id: 'frame:outer',
        layer: 'frame',
        color: 'ByLayer',
        points: [
          [24, 24],
          [1036, 24],
          [1036, 736],
          [24, 736],
        ],
        closed: true,
        style: { strokeWidth: 1.6 },
      }),
      new CadPolyline({
        id: 'frame:inner',
        layer: 'frame',
        color: '#22384d',
        points: [
          [38, 38],
          [1022, 38],
          [1022, 722],
          [38, 722],
        ],
        closed: true,
        style: { strokeWidth: 1 },
      }),
    ],
  },
  {
    id: 'flange',
    label: '法兰主体',
    meta: 'Circle ×9 · 外圆、内孔与螺栓孔',
    color: '#00ffff',
    colorCycle: [4, 7, 2, 6],
    entities: [
      new CadCircle({
        id: 'flange:outer',
        layer: 'flange',
        color: 'ByLayer',
        center: [...flangeCenter],
        radius: 205,
        style: {
          fill: '#102a3a',
          strokeWidth: 2.4,
        },
      }),
      new CadCircle({
        id: 'flange:inner',
        layer: 'flange',
        color: '#3f9fc7',
        center: [...flangeCenter],
        radius: 138,
        style: {
          strokeWidth: 1.1,
          opacity: 0.85,
        },
      }),
      new CadCircle({
        id: 'flange:bore',
        layer: 'flange',
        color: 7,
        center: [...flangeCenter],
        radius: 55,
        style: {
          fill: '#071119',
          strokeWidth: 2,
        },
      }),
      ...boltCenters.map(
        ([x, y], index) =>
          new CadCircle({
            id: `flange:bolt-${index + 1}`,
            layer: 'flange',
            color: '#7bd8ff',
            center: [x, y],
            radius: 15,
            style: {
              fill: '#071119',
              strokeWidth: 1.8,
            },
          }),
      ),
    ],
  },
  {
    id: 'annotations',
    label: '中心线与标注',
    meta: 'Line ×7 · 中心线、尺寸与引线',
    color: '#c0c0c0',
    colorCycle: [9, 5, 3],
    entities: [
      new CadLine({
        id: 'dim:center-h',
        layer: 'annotations',
        color: 8,
        start: [95, 365],
        end: [545, 365],
        style: { strokeWidth: 1, opacity: 0.55 },
      }),
      new CadLine({
        id: 'dim:center-v',
        layer: 'annotations',
        color: 8,
        start: [320, 140],
        end: [320, 590],
        style: { strokeWidth: 1, opacity: 0.55 },
      }),
      new CadLine({
        id: 'dim:line',
        layer: 'annotations',
        color: 'ByLayer',
        start: [115, 100],
        end: [525, 100],
        style: { strokeWidth: 1.2, opacity: 0.85 },
      }),
      new CadLine({
        id: 'dim:ext-left',
        layer: 'annotations',
        color: 'ByLayer',
        start: [115, 152],
        end: [115, 88],
        style: { strokeWidth: 1, opacity: 0.45 },
      }),
      new CadLine({
        id: 'dim:ext-right',
        layer: 'annotations',
        color: 'ByLayer',
        start: [525, 152],
        end: [525, 88],
        style: { strokeWidth: 1, opacity: 0.45 },
      }),
      new CadLine({
        id: 'dim:tick-left',
        layer: 'annotations',
        color: 'ByLayer',
        start: [110, 110],
        end: [120, 90],
        style: { strokeWidth: 1.4 },
      }),
      new CadLine({
        id: 'dim:tick-right',
        layer: 'annotations',
        color: 'ByLayer',
        start: [520, 110],
        end: [530, 90],
        style: { strokeWidth: 1.4 },
      }),
    ],
  },
  {
    id: 'profile',
    label: '阶梯轮廓',
    meta: 'Polyline · 闭合阶梯截面',
    color: '#43e0a4',
    colorCycle: ['#43e0a4', 4, 2],
    entities: [
      new CadPolyline({
        id: 'profile:stepped',
        layer: 'profile',
        color: 'ByLayer',
        points: [
          [635, 455],
          [925, 455],
          [925, 405],
          [865, 405],
          [865, 355],
          [805, 355],
          [805, 305],
          [745, 305],
          [745, 355],
          [685, 355],
          [685, 405],
          [635, 405],
        ],
        closed: true,
        style: {
          fill: '#0e2b24',
          strokeWidth: 2,
          lineJoin: 'round',
        },
        hoverStyle: { fill: '#103a2e' },
        selectedStyle: { fill: '#123f33' },
        draggingStyle: { fill: '#2c3444' },
      }),
    ],
  },
  {
    id: 'ellipse',
    label: '旋转椭圆',
    meta: 'Ellipse · 倾斜 28°',
    color: '#fbbf24',
    colorCycle: ['#fbbf24', 1, 6],
    entities: [
      new CadEllipse({
        id: 'ellipse:rotated',
        layer: 'ellipse',
        color: 'ByLayer',
        center: [790, 585],
        radiusX: 135,
        radiusY: 45,
        rotation: 28,
        style: {
          fill: '#332711',
          strokeWidth: 2.2,
        },
      }),
    ],
  },
  {
    id: 'arcs',
    label: '同心圆弧',
    meta: 'Arc ×2 · 140° 逆时针',
    color: '#fb7185',
    colorCycle: ['#fb7185', 2, 6],
    entities: [
      new CadArc({
        id: 'arc:outer',
        layer: 'arcs',
        color: 'ByLayer',
        center: [790, 165],
        radius: 100,
        startAngle: 20,
        endAngle: 160,
        style: { strokeWidth: 2.4 },
      }),
      new CadArc({
        id: 'arc:inner',
        layer: 'arcs',
        color: '#c084fc',
        center: [790, 165],
        radius: 62,
        startAngle: 20,
        endAngle: 160,
        style: { strokeWidth: 2 },
      }),
    ],
  },
  {
    id: 'blocks',
    label: '块实例',
    meta: 'Block · 插入 / 分解',
    color: '#fbbf24',
    colorCycle: ['#fbbf24', 2, 1],
    entities: [],
  },
]

/** Initial CadCanvas layers; the canvas also keeps its built-in `0` layer. */
export const demoCadLayers: CadLayerData[] = demoLayers.map((layer) => ({
  name: layer.id,
  color: layer.color,
  locked: layer.id === 'frame',
}))

export const demoEntities = demoLayers.flatMap((layer) => layer.entities)
