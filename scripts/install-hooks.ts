import { chmodSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const HOOKS = ['pre-commit', 'commit-msg', 'pre-push'] as const

function runGit(args: string[]) {
  try {
    return Bun.spawnSync(['git', ...args], {
      cwd: root,
      stdout: 'pipe',
      stderr: 'pipe',
    })
  } catch {
    return null
  }
}

const context = runGit(['rev-parse', '--is-inside-work-tree'])
if (context?.exitCode !== 0 || context.stdout.toString().trim() !== 'true') {
  console.log('跳过 Git hooks 安装：当前目录不是 Git 工作树，或未安装 Git。')
  process.exit(0)
}

for (const hook of HOOKS) {
  const hookPath = join(root, '.githooks', hook)
  if (!existsSync(hookPath)) {
    console.error(`无法安装 Git hooks：缺少 ${hookPath}`)
    process.exit(1)
  }
  chmodSync(hookPath, 0o755)
}

const configured = runGit(['config', '--local', 'core.hooksPath', '.githooks'])
if (configured?.exitCode !== 0) {
  const stderr = configured?.stderr.toString().trim()
  if (stderr) console.error(stderr)
  process.exit(configured?.exitCode ?? 1)
}

console.log('Git hooks 已启用：core.hooksPath = .githooks')
