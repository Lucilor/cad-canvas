import { useDemoText } from './locale'

const key = 'text-[#d7a6ff]'
const type = 'text-[#6edcff]'
const str = 'text-[#9be7bc]'
const fn = 'text-[#ffd074]'

export function Snippet() {
  const t = useDemoText()
  return (
    <section
      aria-label={t('用法示例', 'Usage example')}
      className="mt-3.5 overflow-hidden rounded-xl border border-hairline bg-[linear-gradient(145deg,rgba(15,26,40,0.8),rgba(10,18,28,0.6))] max-[920px]:hidden compact:hidden"
    >
      <div className="flex items-center justify-between border-b border-[rgba(148,176,208,0.08)] px-3 py-2 font-mono text-[9.5px] leading-[1.15] font-semibold tracking-[0.08em] text-[#688099] uppercase">
        <span>{t('快速开始', 'Quick start')}</span>
        <span>TypeScript</span>
      </div>
      <pre
        className="m-0 overflow-x-auto px-3 pt-2.25 pb-2.5 font-mono text-[11px] leading-[1.45] text-[#adc0d3]"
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
