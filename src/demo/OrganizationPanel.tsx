import type { BlockOption, SelectionInfo } from './useCadDemo'
import { useDemoText } from './locale'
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

const hints = [
  ['空白拖动框选', 'Drag to box select'],
  ['左→右 窗口', 'Left → right: window'],
  ['右→左 交叉', 'Right → left: crossing'],
  ['Shift 追加', 'Shift: add'],
] as const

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
  const t = useDemoText()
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
            {t('框选与块', 'Selection and blocks')}
          </h2>
        </div>
        <span
          aria-live="polite"
          className="font-mono text-[9.5px] leading-none font-medium tracking-[0.01em] whitespace-nowrap text-[#87b5d8]"
        >
          {t('已选', 'Selected')} {pad2(selection.selectedCount)} ·{' '}
          {t('编组', 'Groups')} {pad2(selection.groupCount)} ·{' '}
          {t('块', 'Blocks')} {pad2(selection.blockCount)}
        </span>
      </div>

      <div
        role="group"
        aria-label={t('选择集组合操作', 'Selection grouping commands')}
        className="mb-1.5 grid grid-cols-3 gap-1.5"
      >
        <button
          type="button"
          title={t(
            '把当前选择集组合为一个单元',
            'Group selected entities into a single unit',
          )}
          className={orgButton}
          disabled={!selection.canGroup}
          onClick={onGroup}
        >
          {t('组合', 'Group')}
        </button>
        <button
          type="button"
          title={t(
            '解散当前选择集中的编组',
            'Dissolve groups in the selection',
          )}
          className={orgButton}
          disabled={!selection.canUngroup}
          onClick={onUngroup}
        >
          {t('取消组合', 'Ungroup')}
        </button>
        <button
          type="button"
          title={t(
            '把选中的块实例分解为独立图元',
            'Explode selected blocks into individual entities',
          )}
          className={orgButton}
          disabled={!selection.canExplode}
          onClick={onExplode}
        >
          {t('分解块', 'Explode')}
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5">
        <select
          aria-label={t('块定义', 'Block definition')}
          title={t('块定义', 'Block definition')}
          disabled={!hasBlocks}
          value={hasBlocks ? selectedBlockName : ''}
          onChange={(event) => onSelectBlock(event.target.value)}
          className={blockSelect}
        >
          {hasBlocks ? (
            blocks.map((block) => (
              <option key={block.name} value={block.name}>
                {block.name} · {block.entityCount} {t('图元', 'entities')}
              </option>
            ))
          ) : (
            <option value="">{t('尚无块定义', 'No block definitions')}</option>
          )}
        </select>
        <button
          type="button"
          title={t(
            '用当前选择集创建可复用的块定义',
            'Create a reusable block from the selection',
          )}
          className={orgButton}
          disabled={!selection.canCreateBlock}
          onClick={onCreateBlock}
        >
          {t('创建块', 'Create')}
        </button>
        <button
          type="button"
          title={t('插入所选块定义的一个新实例', 'Insert the chosen block')}
          className={orgButton}
          disabled={!hasBlocks}
          onClick={onInsertBlock}
        >
          {t('插入', 'Insert')}
        </button>
      </div>

      <p className="mt-1.5 mb-0 flex flex-wrap gap-x-2.5 gap-y-0.75 text-[9.5px] leading-[1.35] text-[#7389a0]">
        {hints.map((hint) => (
          <span
            key={hint[0]}
            className="inline-flex items-center gap-1 whitespace-nowrap"
          >
            <i
              aria-hidden="true"
              className="block size-0.75 rounded-full bg-[#477497]"
            />
            {t(hint[0], hint[1])}
          </span>
        ))}
      </p>
    </section>
  )
}
