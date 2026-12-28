export const workbenchModuleGroups = [
  {
    label: '工具区',
    english: 'Workbench',
    modules: [
      ['ribbon', '顶部菜单栏', 'Top menu bar'],
      ['inspector', '右侧实体详情', 'Right entity inspector'],
      ['statusBar', '底部状态栏', 'Bottom status bar'],
    ],
  },
  {
    label: '画布内模块',
    english: 'Canvas controls',
    modules: [
      ['drawingInfo', '图纸标识', 'Drawing information'],
      ['hints', '操作提示', 'Interaction hints'],
      ['feedback', '操作反馈', 'Interaction feedback'],
      ['drafting', '绘图辅助', 'Drafting aids'],
    ],
  },
] as const

type WorkbenchModule =
  (typeof workbenchModuleGroups)[number]['modules'][number][0]
export type WorkbenchModules = Record<WorkbenchModule, boolean>

export const workbenchStorageKey = 'cadcanvas:workbench-modules:v1'
export const defaultWorkbenchModules: WorkbenchModules = {
  ribbon: true,
  inspector: true,
  statusBar: true,
  drawingInfo: true,
  hints: true,
  feedback: true,
  drafting: true,
}

export function readWorkbenchModules(
  storage?: Pick<Storage, 'getItem'>,
): WorkbenchModules {
  const modules = { ...defaultWorkbenchModules }
  try {
    const saved: unknown = JSON.parse(
      (storage ?? window.localStorage).getItem(workbenchStorageKey) ?? 'null',
    )
    if (typeof saved === 'object' && saved !== null) {
      const preferences = saved as Record<string, unknown>
      // Respect the old hidden layout when both pieces of the new bar were off.
      if (
        preferences.coordinates === false &&
        preferences.viewControls === false
      ) {
        modules.statusBar = false
      }
      for (const { modules: group } of workbenchModuleGroups) {
        for (const [id] of group) {
          const value = preferences[id]
          if (typeof value === 'boolean') modules[id] = value
        }
      }
    }
  } catch {
    // Missing, malformed or inaccessible preferences fall back to defaults.
  }
  return modules
}
