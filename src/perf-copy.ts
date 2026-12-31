import type { DemoLocale } from './demo/localePreference'

export type PerfAction = 'add' | 'remove' | 'clear'
export type PerfBatchKey = Exclude<PerfAction, 'clear'>

const en = {
  pageTitle: 'CadCanvas · Performance Lab',
  description:
    'Benchmark CadCanvas rendering and memory use with custom add and remove batches and optional entity interactions.',
  brandLabel: 'CadCanvas demo',
  brandBadge: 'Stress Lab',
  navigation: 'CadCanvas pages',
  demoLink: 'Demo',
  performanceLink: 'Performance',
  wikiLink: 'Wiki',
  leaferLink: 'Leafer website',
  language: 'Language',
  eyebrow: 'CAD STRESS LAB / CUSTOM BATCH',
  heading: 'Millions of entities?',
  headingAccent: 'Put it to the test.',
  intro:
    'CadCanvas draws CAD entities with Leafer UI. Set separate batch sizes for adding and removing entities, then see the time spent validating, cloning, and rendering.',
  introInteractions:
    'By default, the canvas only pans and zooms. Enable entity interactions as needed.',
  controls: 'Benchmark controls',
  addDescription: 'Six entity types · Random geometry and color',
  removeDescription: 'Sample from the scene without replacement',
  clear: 'Clear',
  batch: 'BATCH',
  ready: 'Ready',
  quantityCaption: 'Batch sizes',
  presets: 'Batch size presets',
  interactionCaption: 'Entity interactions',
  interactionsOff: 'All off',
  interactionsOn: 'All on',
  clearInteractions: 'Turn all off',
  hover: 'Hover',
  click: 'Click',
  doubleClick: 'Double-click',
  drag: 'Drag',
  boxSelect: 'Box select',
  contextMenu: 'Right-click',
  canvasLabel: 'Benchmark canvas',
  stageChip: 'PERF / RANDOM SCENE',
  entities: 'ENTITIES',
  empty: 'Empty scene',
  stageHint: 'Scroll to zoom · Middle-drag to pan',
  metricsLabel: 'Performance metrics',
  metricCount: 'Total entities',
  metricActions: 'Operations',
  metricRender: 'Last render',
  metricPrepare: 'Generation / sampling',
  runTitle: 'Last operation',
  runWaiting: 'Not run yet',
  runAction: 'Action',
  runTotal: 'End-to-end time',
  runMemory: 'JS heap used',
  memoryUnavailable: 'Unavailable in this browser',
  notesTitle: 'What is measured',
  info: 'INFO',
  notesInteraction:
    'All interactions are off by default. Hit testing and interaction-state redraws are not included in the <code>CadCanvas.render()</code> timing.',
  notesTiming: (min: string, max: string) =>
    `Render time only measures <code>CadCanvas.render()</code>. Generation or sampling and end-to-end time are measured separately. Enter a whole number between ${min} and ${max}. The viewport fits the scene when you add the first batch.`,
  add: 'Add',
  remove: 'Remove',
  addInput: 'Entities to add per batch',
  removeInput: 'Entities to remove per batch',
  emptyHint: (addAction: string) =>
    `Select “${addAction}” to start the benchmark.`,
  notesAdd: (count: string) =>
    `Each batch generates ${count} random entities: Line, Polyline, Spline, Circle, Arc, or Ellipse.`,
  notesRemove: (count: string) =>
    `Remove samples ${count} entities without replacement. It is disabled when the scene has fewer entities.`,
  presetLabel: (shortcut: string, count: string) =>
    `${shortcut}: Set both batch sizes to ${count}`,
  presetApplied: (count: string) => `Both batch sizes set to ${count}`,
  activeInteractions: (count: string) => `${count} enabled`,
  invalidQuantity: (key: PerfBatchKey, min: string, max: string) =>
    `${key === 'add' ? 'Add' : 'Remove'} batch size must be a whole number between ${min} and ${max}.`,
  action: (type: PerfAction, count: string) => {
    if (type === 'add') return `Randomly add ${count}`
    if (type === 'remove') return `Randomly remove ${count}`
    return 'Clear scene'
  },
  running: (type: PerfAction, count: string) => {
    if (type === 'add')
      return `Generating and rendering ${count} random entities…`
    if (type === 'remove') return `Randomly removing ${count} entities…`
    return 'Clearing the scene…'
  },
  complete: (type: PerfAction, count: string) => {
    if (type === 'add') return `Added ${count} random entities`
    if (type === 'remove') return `Randomly removed ${count} entities`
    return 'Scene cleared'
  },
  failed: (details: string) => `Operation failed: ${details}`,
}

export const perfCopy: Record<DemoLocale, typeof en> = {
  en,
  'zh-CN': {
    pageTitle: 'CadCanvas · 性能测试',
    description:
      'CadCanvas 性能测试页：自定义每次新增或删除的实体数量，按需开启实体交互，观察渲染耗时与内存占用。',
    brandLabel: 'CadCanvas 演示页',
    brandBadge: '压力测试',
    navigation: 'CadCanvas 页面',
    demoLink: '演示页',
    performanceLink: '性能测试',
    wikiLink: '文档',
    leaferLink: 'Leafer 官网',
    language: '语言',
    eyebrow: 'CAD 压力测试 / 自定义批量',
    heading: '海量实体，',
    headingAccent: '一键压测。',
    intro:
      'CadCanvas 用 Leafer UI 绘制 CAD 实体。自定义每次新增或删除的数量，实时查看校验、克隆与渲染耗时。',
    introInteractions:
      '画布默认关闭实体拾取，仅保留平移与缩放；可按需开启各项实体交互。',
    controls: '性能测试操作',
    addDescription: '六种实体 · 随机几何与颜色',
    removeDescription: '从当前实体中无放回抽样',
    clear: '清空',
    batch: '批次',
    ready: '准备就绪',
    quantityCaption: '每次数量',
    presets: '快捷数量',
    interactionCaption: '实体交互',
    interactionsOff: '全关',
    interactionsOn: '全开',
    clearInteractions: '全部关闭',
    hover: '悬停',
    click: '单击',
    doubleClick: '双击',
    drag: '拖动',
    boxSelect: '框选',
    contextMenu: '右键',
    canvasLabel: '性能测试画布',
    stageChip: '性能测试 / 随机场景',
    entities: '个实体',
    empty: '空场景',
    stageHint: '滚轮缩放 · 中键拖动平移',
    metricsLabel: '性能统计',
    metricCount: '实体总数',
    metricActions: '操作次数',
    metricRender: '上次渲染',
    metricPrepare: '随机生成 / 采样',
    runTitle: '最近一次操作',
    runWaiting: '待运行',
    runAction: '动作',
    runTotal: '端到端耗时',
    runMemory: '已用 JS 堆',
    memoryUnavailable: '当前浏览器不支持',
    notesTitle: '测试口径',
    info: '说明',
    notesInteraction:
      '交互默认全部关闭。开启交互后，指针命中与状态重绘不计入 <code>CadCanvas.render()</code> 的渲染耗时。',
    notesTiming: (min, max) =>
      `渲染耗时仅统计 <code>CadCanvas.render()</code>；生成或采样与端到端耗时另列。数量支持 ${min}–${max} 的整数，首次新增自动适配视图。`,
    add: '新增',
    remove: '删除',
    addInput: '每次新增个数',
    removeInput: '每次删除个数',
    emptyHint: (addAction) => `点击「${addAction}」开始压测。`,
    notesAdd: (count) =>
      `每批随机生成 ${count} 个实体，类型包括直线、多段线、样条曲线、圆、圆弧和椭圆。`,
    notesRemove: (count) =>
      `删除会从当前实体中无放回随机抽取 ${count} 个；当前数量不足时无法删除。`,
    presetLabel: (shortcut, count) =>
      `${shortcut}：同时将新增和删除个数设为 ${count}`,
    presetApplied: (count) => `新增和删除批量均已设为 ${count}`,
    activeInteractions: (count) => `${count} 项开启`,
    invalidQuantity: (key, min, max) =>
      `${key === 'add' ? '新增' : '删除'}个数需为 ${min}–${max} 的整数。`,
    action: (type, count) => {
      if (type === 'add') return `随机新增 ${count}`
      if (type === 'remove') return `随机删除 ${count}`
      return '清空场景'
    },
    running: (type, count) => {
      if (type === 'add') return `正在随机生成并渲染 ${count} 个实体…`
      if (type === 'remove') return `正在随机移除 ${count} 个实体…`
      return '正在清空场景…'
    },
    complete: (type, count) => {
      if (type === 'add') return `已新增 ${count} 个随机实体`
      if (type === 'remove') return `已随机移除 ${count} 个实体`
      return '场景已清空'
    },
    failed: (details) => `操作失败：${details}`,
  },
}

type PerfCopy = typeof en
export type PerfCopyTextKey = {
  [Key in keyof PerfCopy]: PerfCopy[Key] extends string ? Key : never
}[keyof PerfCopy]
