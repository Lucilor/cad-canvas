import { useRef, type ChangeEvent } from 'react'
import type { DataFeedback } from './model'
import { useDemoText } from './locale'
import {
  dataButton,
  panel,
  sectionHead,
  sectionHeading,
  sectionKicker,
} from './styles'

interface DataPanelProps {
  feedback: DataFeedback
  importing: boolean
  onExport(): void
  onImport(file: File): void
  onExportImage(): void
}

const feedbackTone: Record<DataFeedback['state'], string> = {
  idle: 'text-[#71879e]',
  success: 'text-[#7bdcc1]',
  error: 'text-[#ff9b9b]',
}

export function DataPanel({
  feedback,
  importing,
  onExport,
  onImport,
  onExportImage,
}: DataPanelProps) {
  const t = useDemoText()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) onImport(file)
    event.target.value = ''
  }

  return (
    <section
      aria-labelledby="data-heading"
      className={`${panel} mt-2.5 mb-3 px-3 pt-2.25 pb-2`}
    >
      <div className={`${sectionHead} mb-1.5`}>
        <div>
          <p className={`${sectionKicker} text-[#6a89a8]`}>PORTABLE DOCUMENT</p>
          <h2 id="data-heading" className={sectionHeading}>
            {t('数据与图片', 'Data and images')}
          </h2>
        </div>
      </div>

      <div
        role="group"
        aria-label={t(
          '导入导出画布数据与图片',
          'Import and export drawing data and images',
        )}
        className="grid grid-cols-2 gap-1.5"
      >
        <button
          type="button"
          title={t(
            '把当前画布下载为版本化 JSON 文档',
            'Download the drawing as a versioned JSON document',
          )}
          className={dataButton}
          disabled={importing}
          onClick={onExport}
        >
          {t('导出 JSON', 'Export JSON')}
        </button>
        <button
          type="button"
          title={t(
            '从 JSON 文件替换当前画布，校验失败时保持原画布不变',
            'Replace the drawing with a valid JSON document',
          )}
          className={dataButton}
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
        >
          {t('导入 JSON', 'Import JSON')}
        </button>
        <button
          type="button"
          title={t(
            '按当前视口下载 2× 像素密度的 PNG 图片，不含选框、悬停高亮等交互样式',
            'Download the current view as a 2× PNG without interaction overlays',
          )}
          className={`${dataButton} col-span-2`}
          disabled={importing}
          onClick={onExportImage}
        >
          {t('导出图片', 'Export image')}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={handleFileChange}
        />
      </div>

      <p className="mx-0.5 mt-1.75 mb-0 text-[10px] leading-[1.45] text-[#6c859f]">
        {t(
          'JSON 保留图层、实体、块、分组、样式与自定义属性',
          'JSON retains layers, entities, blocks, groups, styles, and custom properties.',
        )}
      </p>
      <p className="mx-0.5 mt-0.5 mb-0 text-[10px] leading-[1.45] text-[#6c859f]">
        {t(
          'PNG 导出当前视口 · 2× 像素密度 · 不含交互高亮与选框',
          'PNG captures the current view at 2× density without highlights or selection boxes.',
        )}
      </p>
      <p
        role="status"
        aria-live="polite"
        data-state={feedback.state}
        className={`mx-0.5 mt-1.25 mb-0 text-[10px] leading-[1.45] wrap-anywhere ${feedbackTone[feedback.state]}`}
      >
        {feedback.state === 'idle'
          ? t(feedback.message, 'No import or export yet')
          : feedback.message}
      </p>
    </section>
  )
}
