import {
  BotMessageSquare,
  ChartNoAxesCombined,
  ChartScatter,
  Languages,
  Moon,
  SlidersHorizontal,
  Sun,
  Table2,
  Wrench,
} from 'lucide-react'
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'

import { Notices } from './components/controls/Notices'
import { notify } from './components/controls/notify'
import { ImportData } from './components/data/ImportData'
import { MethodPicker } from './components/views/MethodPicker'
import { ToolsView } from './components/views/ToolsView'
import { VariableView } from './components/views/VariableView'
import { Activity } from './components/widgets/Activity'
import { useData } from './hooks/useData'
import { useLanguage, useText } from './hooks/useLanguage'
import { useNav, MAIN_PAGES_LABELS, WorkspaceNav } from './hooks/useNav'
import { useStates, watchTheme } from './hooks/useStates'
import { setLanguage } from './lib/locale'
import { menuName } from './lib/menu'

const WorkspaceStyles = lazy(() => import('./components/views/WorkspaceStyles'))
const PlotsView = lazy(() =>
  import('./components/views/PlotsView').then((m) => ({ default: m.PlotsView })),
)
const StatisticsView = lazy(() =>
  import('./components/views/StatisticsView').then((m) => ({ default: m.StatisticsView })),
)
const AssistantDrawer = lazy(() => import('./components/assistant/Drawer'))
const PreviewData = lazy(() =>
  import('./components/data/PreviewData').then((m) => ({ default: m.PreviewData })),
)
const DataSummary = lazy(() =>
  import('./components/data/DataBar').then((m) => ({ default: m.DataSummary })),
)
const DataActions = lazy(() =>
  import('./components/data/DataBar').then((m) => ({ default: m.DataActions })),
)
const sections = {
  [MAIN_PAGES_LABELS.DATA]: [ImportData, Table2],
  [MAIN_PAGES_LABELS.VARIABLE]: [VariableView, SlidersHorizontal],
  [MAIN_PAGES_LABELS.PLOTS]: [PlotsView, ChartScatter],
  [MAIN_PAGES_LABELS.STATISTICS]: [StatisticsView, ChartNoAxesCombined],
  [MAIN_PAGES_LABELS.TOOLS]: [ToolsView, Wrench],
} as const

function Menu({ openAssistant }: { openAssistant: () => void }) {
  const tr = useText()
  const lang = useLanguage()
  const languageTitle = lang === 'zh' ? 'Switch to English' : '切换到中文'
  const dark = useStates((s) => s.isDarkMode)
  const toggle = useStates((s) => s.toggleTheme)
  const hasData = useData((s) => Boolean(s.data))
  const disabled = useStates((s) => s.disabled)
  const page = useNav((s) => s.activeMainPage)
  const navigate = useNav((s) => s.setMainPage)
  const modeTitle = dark
    ? tr('切换到浅色主题', 'Switch to light mode')
    : tr('切换到深色主题', 'Switch to dark mode')
  return (
    <nav aria-label={tr('主导航', 'Main navigation')} className="nav-bar-group">
      <div className="nav-settings">
        <button
          type="button"
          className="header-control header-icon"
          aria-label={languageTitle}
          title={languageTitle}
          lang={lang === 'zh' ? 'en' : 'zh-CN'}
          disabled={disabled}
          onClick={() => setLanguage(lang === 'zh' ? 'en' : 'zh')}
        >
          <Languages size={17} aria-hidden />
        </button>
        <button
          className="header-control header-icon"
          aria-label={modeTitle}
          title={modeTitle}
          onClick={toggle}
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
      <div className="nav-tabs">
        {Object.values(MAIN_PAGES_LABELS).map((label) => {
          const caption = menuName(label, lang)
          const Icon = sections[label][1]
          const locked =
            !hasData && label !== MAIN_PAGES_LABELS.DATA && label !== MAIN_PAGES_LABELS.TOOLS
          return (
            <button
              key={label}
              aria-label={caption}
              aria-current={page === label ? 'page' : undefined}
              title={locked ? tr('导入数据后使用{0}', 'Import data to use {0}', caption) : caption}
              aria-disabled={locked || disabled}
              onClick={() => {
                if (!locked && !disabled) navigate(label)
              }}
              className="header-control nav-tab"
            >
              <Icon size={17} aria-hidden />
              <span>{caption}</span>
            </button>
          )
        })}
      </div>
      <button
        className="header-control nav-assistant"
        disabled={disabled}
        onClick={openAssistant}
        title={tr('AI 助手', 'AI assistant')}
        aria-label={tr('AI 助手', 'AI assistant')}
      >
        <BotMessageSquare size={16} />
        <span>AI</span>
      </button>
    </nav>
  )
}

function OpeningAssistant() {
  const tr = useText()
  useEffect(() => notify.loading(tr('正在打开 AI 助手', 'Opening AI assistant')), [tr])
  return null
}

function ErrorFallback({ error, resetErrorBoundary }: FallbackProps) {
  const tr = useText()
  return (
    <div role="alert" className="grid h-full place-content-center gap-4 p-6 text-center">
      <h1>{tr('页面加载失败', 'Page failed to load')}</h1>
      <p>{error instanceof Error ? error.message : tr('发生未知错误', 'Unexpected error')}</p>
      <button className="paper-button" onClick={resetErrorBoundary}>
        {tr('返回数据', 'Back to data')}
      </button>
      <a href="https://github.com/LeafYeeXYZ/PsychPen/issues" target="_blank" rel="noreferrer">
        {tr('反馈问题', 'Report an issue')}
      </a>
    </div>
  )
}

export function App() {
  const lang = useLanguage()
  const tr = useText()
  const hasData = useData((s) => Boolean(s.data))
  const nav = useNav()
  const page = nav.activeMainPage
  const [showAI, setShowAI] = useState<boolean | null>(null)
  const showTable = page === '数据' && hasData
  const landing = page === '数据' && !hasData
  // Keep the current workspace mounted while React loads the next page and its method.
  const target = useMemo(() => ({ nav, view: nav.currentPageInfo(), showTable }), [nav, showTable])
  const deferred = useDeferredValue(target)
  const shown = landing ? target : deferred
  const waiting = shown.view !== target.view || shown.showTable !== showTable
  const visible = shown.nav.activeMainPage
  const Page = shown.showTable ? PreviewData : sections[visible][0]
  const revision = useData((s) => s.revision)
  const analysis = visible === '绘图' || visible === '统计'
  const loadingLabel = tr('正在加载{0}工作区', 'Loading {0}', menuName(page, lang))
  useEffect(() => {
    if (!waiting) return
    let close: (() => void) | undefined
    const timer = window.setTimeout(() => {
      close = notify.loading(loadingLabel)
    }, 200)
    return () => {
      clearTimeout(timer)
      close?.()
    }
  }, [waiting, loadingLabel])
  useEffect(watchTheme, [])
  useEffect(() => {
    const tagline = tr(
      '运行在浏览器内的高性能统计软件',
      'High-performance statistical software for your browser',
    )
    document.title = landing ? 'PsychPen' : 'PsychPen · ' + menuName(page, lang)
    const description = document.querySelector<HTMLMetaElement>('meta[name=description]')
    if (description) description.content = 'PsychPen · ' + tagline
  }, [page, landing, lang, tr])
  return (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      resetKeys={[page]}
      onReset={() => {
        nav.setMainPage('数据')
        setShowAI(false)
      }}
    >
      <div className="app-shell bg">
        <header
          className="site-header"
          data-view={showTable ? 'table' : page === '数据' ? 'landing' : 'method'}
        >
          {showTable ? (
            <Suspense fallback={null}>
              <DataSummary />
            </Suspense>
          ) : (
            <MethodPicker key={page} />
          )}
          <Menu openAssistant={() => setShowAI(true)} />
          {showTable && (
            <Suspense fallback={null}>
              <DataActions />
            </Suspense>
          )}
        </header>
        <Suspense fallback={<Activity label={loadingLabel} />}>
          <main
            key={shown.view}
            className="workspace-body"
            aria-label={menuName(visible, lang)}
            aria-busy={waiting}
            inert={waiting}
          >
            <WorkspaceNav value={shown.nav}>
              {(shown.showTable || visible !== '数据') && <WorkspaceStyles />}
              <Page key={analysis ? revision : visible} />
            </WorkspaceNav>
          </main>
        </Suspense>
      </div>
      <Notices />
      {showAI !== null && (
        <Suspense fallback={showAI ? <OpeningAssistant /> : null}>
          <WorkspaceStyles />
          <AssistantDrawer open={showAI} close={() => setShowAI(false)} />
        </Suspense>
      )}
    </ErrorBoundary>
  )
}
