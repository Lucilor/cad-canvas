import { describe, expect, test } from 'bun:test'
import {
  defaultWorkbenchModules,
  readWorkbenchModules,
  workbenchStorageKey,
} from '../src/demo/workbenchModules'

describe('workbench module preferences', () => {
  test('restores saved visibility per module while rejecting invalid entries', () => {
    const restored = readWorkbenchModules({
      getItem(key) {
        expect(key).toBe(workbenchStorageKey)
        return '{"ribbon":false,"statusBar":false,"hints":"false","other":false}'
      },
    })
    expect(restored).toEqual({
      ...defaultWorkbenchModules,
      ribbon: false,
      statusBar: false,
    })
  })

  test('migrates the footer only when both old controls were hidden', () => {
    for (const [saved, visible] of [
      ['{"coordinates":false}', true],
      ['{"viewControls":false}', true],
      ['{"coordinates":false,"viewControls":false}', false],
      ['{"coordinates":false,"viewControls":false,"statusBar":true}', true],
    ] as const) {
      expect(readWorkbenchModules({ getItem: () => saved }).statusBar).toBe(
        visible,
      )
    }
  })

  test('uses defaults when storage is empty, malformed or unavailable', () => {
    for (const value of [null, '[]', 'broken JSON']) {
      expect(readWorkbenchModules({ getItem: () => value })).toEqual(
        defaultWorkbenchModules,
      )
    }
    expect(
      readWorkbenchModules({
        getItem() {
          throw new Error('Storage disabled')
        },
      }),
    ).toEqual(defaultWorkbenchModules)
  })
})
