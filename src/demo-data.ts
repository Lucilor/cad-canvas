import {
  CadArc,
  CadCircle,
  CadDimension,
  CadEllipse,
  CadLine,
  CadMText,
  CadPolyline,
  CadSpline,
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
  hover: { color: '#176185', strokeWidth: 2.8, opacity: 1 },
  selected: { color: '#006ac9', strokeWidth: 3.2, opacity: 1 },
  dragging: { color: '#aa5010', strokeWidth: 3.6, opacity: 1 },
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
        properties: {
          name: '图框外线',
          paperSize: 'A3',
          projection: '第一角画法',
        },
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
        properties: { name: '图框内线' },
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
    color: '#147ca5',
    colorCycle: ['#147ca5', 5, 2, 6],
    entities: [
      new CadCircle({
        id: 'flange:outer',
        properties: {
          name: '法兰外圆',
          material: '45 钢',
          partNumber: 'FLG-001',
        },
        layer: 'flange',
        color: 'ByLayer',
        center: [...flangeCenter],
        radius: 205,
        style: {
          fill: '#dcebf3',
          strokeWidth: 2.4,
        },
      }),
      new CadCircle({
        id: 'flange:inner',
        properties: { name: '法兰内环' },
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
        properties: { name: '中心内孔' },
        layer: 'flange',
        color: '#264862',
        center: [...flangeCenter],
        radius: 55,
        style: {
          fill: '#f7f9fb',
          strokeWidth: 2,
        },
      }),
      ...boltCenters.map(
        ([x, y], index) =>
          new CadCircle({
            id: `flange:bolt-${index + 1}`,
            properties: {
              name: `螺栓孔 ${String(index + 1).padStart(2, '0')}`,
            },
            layer: 'flange',
            color: '#4387a9',
            center: [x, y],
            radius: 15,
            style: {
              fill: '#f7f9fb',
              strokeWidth: 1.8,
            },
          }),
      ),
    ],
  },
  {
    id: 'annotations',
    label: '中心线与标注',
    meta: 'Line ×2 · Dimension ×3 · 线性 / 对齐 / 角度',
    color: '#415a70',
    colorCycle: [9, 5, 3],
    entities: [
      new CadLine({
        id: 'dim:center-h',
        properties: { name: '水平中心线' },
        layer: 'annotations',
        color: 8,
        start: [95, 365],
        end: [545, 365],
        style: { strokeWidth: 1, opacity: 0.55 },
      }),
      new CadLine({
        id: 'dim:center-v',
        properties: { name: '垂直中心线' },
        layer: 'annotations',
        color: 8,
        start: [320, 140],
        end: [320, 590],
        style: { strokeWidth: 1, opacity: 0.55 },
      }),
      new CadDimension({
        id: 'dim:linear',
        properties: { name: '法兰外径线性标注' },
        layer: 'annotations',
        color: 'ByLayer',
        dimensionType: 'linear',
        start: [115, 160],
        end: [525, 160],
        dimensionLinePoint: [0, 100],
        axis: 'horizontal',
        arrow: { type: 'closed', size: 10 },
        textStyle: { height: 15, fill: '#176185' },
        dimensionLineStyle: { strokeWidth: 1.2, opacity: 0.9 },
        extensionLineStyle: { strokeWidth: 1, opacity: 0.55 },
        arrowStyle: { fill: '#415a70' },
      }),
      new CadDimension({
        id: 'dim:aligned',
        properties: { name: '阶梯斜向对齐标注' },
        layer: 'annotations',
        color: '#a16c0f',
        dimensionType: 'aligned',
        start: [635, 455],
        end: [925, 405],
        dimensionLinePoint: [760, 525],
        arrow: { type: 'open', size: 9 },
        textStyle: { height: 14, fill: '#785009' },
        dimensionLineStyle: { strokeWidth: 1.25 },
        extensionLineStyle: { opacity: 0.45 },
        arrowStyle: { strokeWidth: 1.5 },
      }),
      new CadDimension({
        id: 'dim:angular',
        properties: { name: '外圆弧角度标注' },
        layer: 'annotations',
        color: '#b53858',
        dimensionType: 'angular',
        center: [790, 165],
        start: [890, 165],
        end: [696, 199],
        radius: 118,
        arrow: { type: 'tick', size: 10 },
        textStyle: { height: 13, fill: '#8f2441' },
        dimensionLineStyle: { strokeWidth: 1.25 },
        extensionLineStyle: { opacity: 0.55 },
        arrowStyle: { strokeWidth: 1.8 },
      }),
    ],
  },
  {
    id: 'profile',
    label: '阶梯轮廓',
    meta: 'Polyline · 闭合阶梯截面',
    color: '#238060',
    colorCycle: ['#238060', 4, 2],
    entities: [
      new CadPolyline({
        id: 'profile:stepped',
        properties: { name: '阶梯轮廓' },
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
          fill: '#e2f1e8',
          strokeWidth: 2,
          lineJoin: 'round',
        },
        hoverStyle: { fill: '#d6efeb' },
        selectedStyle: { fill: '#d0e7f6' },
        draggingStyle: { fill: '#faead6' },
      }),
    ],
  },
  {
    id: 'ellipse',
    label: '旋转椭圆',
    meta: 'Ellipse · 倾斜 28°',
    color: '#a16c0f',
    colorCycle: ['#a16c0f', 1, 6],
    entities: [
      new CadEllipse({
        id: 'ellipse:rotated',
        properties: { name: '旋转椭圆' },
        layer: 'ellipse',
        color: 'ByLayer',
        center: [790, 585],
        radiusX: 135,
        radiusY: 45,
        rotation: 28,
        style: {
          fill: '#fbefd6',
          strokeWidth: 2.2,
        },
      }),
    ],
  },
  {
    id: 'arcs',
    label: '同心圆弧',
    meta: 'Arc ×2 · 140° 逆时针',
    color: '#b53858',
    colorCycle: ['#b53858', 2, 6],
    entities: [
      new CadArc({
        id: 'arc:outer',
        properties: { name: '同心外弧' },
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
        properties: { name: '同心内弧' },
        layer: 'arcs',
        color: '#8551bd',
        center: [790, 165],
        radius: 62,
        startAngle: 20,
        endAngle: 160,
        style: { strokeWidth: 2 },
      }),
    ],
  },
  {
    id: 'mtext',
    label: '多行文本',
    meta: 'MText · 中文 / 多行',
    color: '#126b7c',
    colorCycle: ['#126b7c', 1, 4],
    entities: [
      new CadMText({
        id: 'mtext:note',
        properties: { name: '多行说明' },
        layer: 'mtext',
        color: 'ByLayer',
        position: [520, 420],
        text: 'CAD Canvas\n支持 MTEXT 多行文本',
        height: 18,
        width: 210,
        align: 'top-left',
        lineHeight: 1.25,
      }),
    ],
  },
  {
    id: 'spline',
    label: '样条曲线',
    meta: 'Spline ×2 · 开放 / 闭合示例',
    color: '#7858c7',
    colorCycle: ['#7858c7', '#1c77a3', 5, 6],
    entities: [
      new CadSpline({
        id: 'spline:wave',
        properties: { name: '开放波浪样条' },
        layer: 'spline',
        color: 'ByLayer',
        points: [
          [120, 640],
          [210, 680],
          [310, 630],
          [410, 685],
          [510, 640],
        ],
        style: {
          strokeWidth: 2.6,
          lineCap: 'round',
        },
      }),
      new CadSpline({
        id: 'spline:closed',
        properties: { name: '闭合样条示例' },
        layer: 'spline',
        color: '#1c77a3',
        points: [
          [570, 675],
          [610, 702],
          [650, 675],
          [610, 648],
        ],
        closed: true,
        style: {
          fill: '#e4effa',
          strokeWidth: 2.4,
          lineJoin: 'round',
        },
      }),
    ],
  },
  {
    id: 'blocks',
    label: '块实例',
    meta: 'Block · 插入 / 分解',
    color: '#a16c0f',
    colorCycle: ['#a16c0f', 2, 1],
    entities: [],
  },
]

/** Initial CadCanvas layers; the canvas also keeps its built-in `0` layer. */
export const demoCadLayers: CadLayerData[] = demoLayers.map((layer) => ({
  name: layer.id,
  color: layer.color,
  locked: layer.id === 'frame',
}))

/** Demo document metadata lives under the canvas' custom `properties` wrapper. */
export const demoDocumentProperties = {
  name: 'Flange assembly',
  application: 'CadCanvas Demo',
  drawingNumber: 'FLG-001',
  revision: 'A',
  sheet: { size: 'A3', units: 'mm', scale: 1 },
}

export const demoEntities = demoLayers.flatMap((layer) => layer.entities)
