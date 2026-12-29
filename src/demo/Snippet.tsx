import { useDemoText } from './locale'

const key = 'workbench-snippet-key'
const type = 'workbench-snippet-type'
const str = 'workbench-snippet-string'
const fn = 'workbench-snippet-function'

export function Snippet() {
  const t = useDemoText()
  return (
    <section
      aria-label={t('用法示例', 'Usage example')}
      className="workbench-panel mt-3.5 overflow-hidden rounded-xl border"
    >
      <div className="workbench-muted flex items-center justify-between border-b border-[var(--edge)] px-3 py-2 font-mono text-[9.5px] leading-[1.15] font-semibold tracking-[0.08em] uppercase">
        <span>{t('快速开始', 'Quick start')}</span>
        <span>TypeScript</span>
      </div>
      <pre
        className="m-0 overflow-x-auto px-3 pt-2.25 pb-2.5 font-mono text-[11px] leading-[1.45]"
        style={{ tabSize: 2 }}
      >
        <code>
          <span className={key}>const</span> wall ={' '}
          <span className={key}>new</span>{' '}
          <span className={type}>CadCircle</span>({'{'}
          {'\n'} id: <span className={str}>'c1'</span>, layer:{' '}
          <span className={str}>'WALL'</span>, color:{' '}
          <span className={str}>'ByLayer'</span>,{'\n'} center: [0, 0], radius:
          40,{'\n'} hoverStyle: {'{'} stroke:{' '}
          <span className={str}>'#d9f7ff'</span> {'}'},{'\n'}
          {'}'}){'\n'}
          canvas.<span className={fn}>render</span>([wall]){'\n'}
          canvas.<span className={fn}>updateLayer</span>(
          <span className={str}>'WALL'</span>, {'{'} color: 1 {'}'})
        </code>
      </pre>
    </section>
  )
}
