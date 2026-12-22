import { describe, expect, it } from 'bun:test'

import {
  getCommitMessageHeader,
  validateCommitMessage,
} from '../scripts/check-commit-message'

describe('commit message validation', () => {
  const validHeaders = [
    'feat: add git hooks',
    'fix(canvas): keep the viewport centered',
    'feat(api)!: replace legacy options',
    'docs: document hook installation',
    'build(deps): update leafer packages',
    'ci: verify the package',
    'chore: release v0.1.0-beta.2',
    'perf: reduce render allocations',
    'refactor(cad): simplify layer resolution',
    'revert: undo layer ordering change',
    'style: format source files',
    'test: cover commit message validation',
  ]

  for (const header of validHeaders) {
    it(`accepts ${header}`, () => {
      expect(validateCommitMessage(header)).toBeNull()
    })
  }

  it('finds the title after blank lines and comment lines', () => {
    const message =
      '# Please enter the commit message.\n\nfix: read the right header\n\n# Changes:\n'
    expect(getCommitMessageHeader(message)).toBe('fix: read the right header')
    expect(validateCommitMessage(message)).toBeNull()
  })

  it('allows merge, revert, and autosquash titles', () => {
    const headers = [
      "Merge branch 'main' into feature/hooks",
      'Revert "feat: add hooks"',
      'fixup! feat: add git hooks',
      'squash! fix(canvas): keep the viewport centered',
      'amend! docs: document hook installation',
    ]
    for (const header of headers) {
      expect(validateCommitMessage(`${header}\n\nDetails`)).toBeNull()
    }
  })

  it('rejects empty and comment-only messages', () => {
    expect(validateCommitMessage('')).toBe('提交信息不能为空。')
    expect(validateCommitMessage('\n  \n# comment only\n')).toBe(
      '提交信息不能为空。',
    )
  })

  it('rejects unknown, uppercase, incomplete, and untyped titles', () => {
    const headers = [
      'feature: unsupported type',
      'Feat: type must be lowercase',
      'fix(canvas) missing colon',
      'fix:',
      'fix: ',
      'fix:no space',
      'fix(scope with no closing paren: bad scope',
      'update the documentation',
      'WIP hooks',
    ]
    for (const header of headers) {
      const error = validateCommitMessage(header)
      expect(error).not.toBeNull()
      expect(error).toContain('Conventional Commits')
      expect(error).toContain(header)
    }
  })
})
