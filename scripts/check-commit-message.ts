const CONVENTIONAL_TYPES = [
  'build',
  'chore',
  'ci',
  'docs',
  'feat',
  'fix',
  'perf',
  'refactor',
  'revert',
  'style',
  'test',
] as const

const CONVENTIONAL_HEADER = new RegExp(
  `^(?:${CONVENTIONAL_TYPES.join('|')})(?:\\([^()\\r\\n]+\\))?!?: \\S.*$`,
)

const GENERATED_PREFIXES = [
  'Merge ',
  'Revert ',
  'fixup! ',
  'squash! ',
  'amend! ',
] as const

const USAGE = '用法: bun run scripts/check-commit-message.ts <commit-msg-file>'

export function getCommitMessageHeader(message: string): string {
  for (const line of message.split(/\r?\n/)) {
    const candidate = line.trim()
    if (candidate === '' || candidate.startsWith('#')) continue
    return candidate
  }
  return ''
}

export function validateCommitMessage(message: string): string | null {
  const header = getCommitMessageHeader(message)
  if (header === '') return '提交信息不能为空。'
  if (GENERATED_PREFIXES.some((prefix) => header.startsWith(prefix)))
    return null
  if (CONVENTIONAL_HEADER.test(header)) return null

  return [
    `提交信息标题不符合 Conventional Commits：${header}`,
    '格式：<type>(<scope>)?!?: <subject>',
    `type：${CONVENTIONAL_TYPES.join(' / ')}`,
    '示例：feat(canvas): add layer visibility controls',
    '示例：fix: preserve arc geometry after rendering',
    'Merge、Revert 及 fixup!/squash!/amend! 自动生成的标题会被放行。',
  ].join('\n')
}

if (import.meta.main) {
  const messageFile = process.argv[2]
  if (messageFile === undefined) {
    console.error(USAGE)
    process.exit(2)
  }

  let message: string
  try {
    message = await Bun.file(messageFile).text()
  } catch (error) {
    console.error(`无法读取提交信息文件：${messageFile}`)
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(2)
  }

  const error = validateCommitMessage(message)
  if (error !== null) {
    console.error(`\n✖ ${error}\n`)
    console.error('请修改提交信息，或使用 git commit --no-verify 临时跳过。')
    process.exit(1)
  }
}
