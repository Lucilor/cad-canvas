import { useRef, type ChangeEvent } from 'react'
import type { DataFeedback } from './model'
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
}: DataPanelProps) {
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
            JSON 数据
          </h2>
        </div>
      </div>

      <div
        role="group"
        aria-label="导入导出画布数据"
        className="grid grid-cols-2 gap-1.5"
      >
        <button
          type="button"
          title="把当前画布下载为版本化 JSON 文档"
          className={dataButton}
          disabled={importing}
          onClick={onExport}
        >
          导出 JSON
        </button>
        <button
          type="button"
          title="从 JSON 文件替换当前画布，校验失败时保持原画布不变"
          className={dataButton}
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
        >
          导入 JSON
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
        保留图层、实体、块、分组、样式与自定义属性
      </p>
      <p
        role="status"
        aria-live="polite"
        data-state={feedback.state}
        className={`mx-0.5 mt-1.25 mb-0 text-[10px] leading-[1.45] wrap-anywhere ${feedbackTone[feedback.state]}`}
      >
        {feedback.message}
      </p>
    </section>
  )
}
