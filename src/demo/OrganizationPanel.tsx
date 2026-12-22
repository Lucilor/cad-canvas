import type { BlockOption, SelectionInfo } from './useCadDemo'
import {
  blockSelect,
  orgButton,
  panel,
  sectionHead,
  sectionHeading,
  sectionKicker,
} from './styles'

interface OrganizationPanelProps {
  selection: SelectionInfo
  blocks: BlockOption[]
  selectedBlockName: string
  onGroup(): void
  onUngroup(): void
  onExplode(): void
  onCreateBlock(): void
  onInsertBlock(): void
  onSelectBlock(name: string): void
}

const pad2 = (value: number) => String(value).padStart(2, '0')

const hints = ['空白拖动框选', '左→右 窗口', '右→左 交叉', 'Shift 追加']

export function OrganizationPanel({
  selection,
  blocks,
  selectedBlockName,
  onGroup,
  onUngroup,
  onExplode,
  onCreateBlock,
  onInsertBlock,
  onSelectBlock,
}: OrganizationPanelProps) {
  const hasBlocks = blocks.length > 0
  return (
    <section
      aria-labelledby="organization-heading"
      className={`${panel} mt-2 px-3 pt-2.25 pb-2`}
    >
      <div className={`${sectionHead} mb-1.5`}>
        <div>
          <p className={`${sectionKicker} text-[#6a89a8]`}>
            SELECTION &amp; BLOCKS
          </p>
          <h2 id="organization-heading" className={sectionHeading}>
            框选与块
          </h2>
        </div>
        <span
          aria-live="polite"
          className="font-mono text-[9.5px] leading-none font-medium tracking-[0.01em] whitespace-nowrap text-[#87b5d8]"
        >
          {`已选 ${pad2(selection.selectedCount)} · 编组 ${pad2(selection.groupCount)} · 块 ${pad2(selection.blockCount)}`}
        </span>
      </div>

      <div
        role="group"
        aria-label="选择集组合操作"
        className="mb-1.5 grid grid-cols-3 gap-1.5"
      >
        <button
          type="button"
          title="把当前选择集组合为一个单元"
          className={orgButton}
          disabled={!selection.canGroup}
          onClick={onGroup}
        >
          组合
        </button>
        <button
          type="button"
          title="解散当前选择集中的编组"
          className={orgButton}
          disabled={!selection.canUngroup}
          onClick={onUngroup}
        >
          取消组合
        </button>
        <button
          type="button"
          title="把选中的块实例分解为独立图元"
          className={orgButton}
          disabled={!selection.canExplode}
          onClick={onExplode}
        >
          分解块
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5">
        <select
          aria-label="块定义"
          title="块定义"
          disabled={!hasBlocks}
          value={hasBlocks ? selectedBlockName : ''}
          onChange={(event) => onSelectBlock(event.target.value)}
          className={blockSelect}
        >
          {hasBlocks ? (
            blocks.map((block) => (
              <option key={block.name} value={block.name}>
                {block.name} · {block.entityCount} 图元
              </option>
            ))
          ) : (
            <option value="">尚无块定义</option>
          )}
        </select>
        <button
          type="button"
          title="用当前选择集创建可复用的块定义"
          className={orgButton}
          disabled={!selection.canCreateBlock}
          onClick={onCreateBlock}
        >
          创建块
        </button>
        <button
          type="button"
          title="插入所选块定义的一个新实例"
          className={orgButton}
          disabled={!hasBlocks}
          onClick={onInsertBlock}
        >
          插入
        </button>
      </div>

      <p className="mt-1.5 mb-0 flex flex-wrap gap-x-2.5 gap-y-0.75 text-[9.5px] leading-[1.35] text-[#7389a0]">
        {hints.map((hint) => (
          <span
            key={hint}
            className="inline-flex items-center gap-1 whitespace-nowrap"
          >
            <i
              aria-hidden="true"
              className="block size-0.75 rounded-full bg-[#477497]"
            />
            {hint}
          </span>
        ))}
      </p>
    </section>
  )
}
