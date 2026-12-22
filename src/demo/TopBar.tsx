import { ArrowIcon, BrandIcon } from './icons'

const topLinkClass =
  'inline-flex items-center gap-1.5 rounded-sm px-1 py-1.75 text-[12.5px] text-[#c4d3e3] no-underline transition-colors duration-180 hover:text-[#7fe3ff] max-[560px]:text-xs max-[560px]:whitespace-nowrap max-[360px]:px-0.75 max-[360px]:text-[11px]'

export function TopBar() {
  return (
    <header className="relative z-3 flex h-16 flex-none items-center justify-between border-b border-[rgba(148,178,210,0.09)] bg-[rgba(7,12,18,0.52)] px-7 backdrop-blur-[14px] max-[1160px]:px-5.5 max-[560px]:h-14.5 max-[560px]:px-4 max-[360px]:px-3">
      <a
        href="/"
        aria-label="CadCanvas 首页"
        className="inline-flex items-center gap-2.75 rounded-sm text-[#f1f6fb] no-underline max-[560px]:gap-2.25"
      >
        <span className="grid size-8 flex-none place-items-center rounded-[10px] border border-[rgba(101,214,255,0.3)] bg-[linear-gradient(145deg,#1d3f5a,#102231)] text-[#7fe3ff] shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_8px_20px_rgba(0,0,0,0.25)]">
          <BrandIcon className="size-5.5" />
        </span>
        <span className="text-lg leading-none font-bold tracking-tight">
          Cad<span className="text-[#8fdcfa]">Canvas</span>
        </span>
        <span className="rounded-full border border-[rgba(102,196,232,0.2)] bg-[rgba(41,99,123,0.16)] px-2 py-1.25 font-mono text-[10px] leading-none font-semibold tracking-[0.06em] text-[#8db6cb] uppercase max-[560px]:hidden">
          Leafer UI
        </span>
      </a>

      <nav
        aria-label="相关信息"
        className="flex items-center gap-5 text-[12.5px] max-[560px]:gap-1 max-[560px]:text-xs max-[360px]:gap-0.5"
      >
        <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.02em] text-faint max-[560px]:hidden">
          <i
            aria-hidden="true"
            className="block size-1.5 rounded-full bg-[#4ade80] shadow-[0_0_0_4px_rgba(74,222,128,0.1)]"
          />
          TypeScript · Ready
        </span>
        <a className={topLinkClass} href="/perf.html">
          性能测试
        </a>
        <a
          className={topLinkClass}
          href="https://www.leaferjs.com/"
          target="_blank"
          rel="noreferrer"
        >
          Leafer 官网
          <ArrowIcon className="size-3.25 stroke-[1.4]" />
        </a>
      </nav>
    </header>
  )
}
