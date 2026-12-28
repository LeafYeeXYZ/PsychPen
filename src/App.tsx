import {
  X,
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
import { lazy, Suspense, useDeferredValue, useEffect, useState } from 'react'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'

import { ImportData } from './components/data/ImportData'
import { MethodPicker } from './components/views/MethodPicker'
import { ToolsView } from './components/views/ToolsView'
import { VariableView } from './components/views/VariableView'
import { Activity } from './components/widgets/Activity'
import { useData } from './hooks/useData'
import { useLanguage, useText } from './hooks/useLanguage'
import { useNav, MAIN_PAGES_LABELS } from './hooks/useNav'
import { useStates, watchTheme } from './hooks/useStates'
import { setLanguage } from './lib/locale'
import { menuName } from './lib/menu'

const Controls = lazy(() => import('./components/views/Controls'))
const PlotsView = lazy(() =>
  import('./components/views/PlotsView').then((m) => ({ default: m.PlotsView })),
)
const StatisticsView = lazy(() =>
  import('./components/views/StatisticsView').then((m) => ({ default: m.StatisticsView })),
)
const Drawer = lazy(() => import('antd/es/drawer'))
const AI = lazy(() => import('./components/assistant/AI').then((m) => ({ default: m.AI })))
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
        <span>{tr('AI 助手', 'AI')}</span>
      </button>
    </nav>
  )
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
  const page = useNav((s) => s.activeMainPage)
  const view = useNav((s) => s.currentPageInfo())
  const navigate = useNav((s) => s.setMainPage)
  const [showAI, setShowAI] = useState<boolean | null>(null)
  // 先响应导航，等表头和内容一起就绪后切换，避免连续显示多层加载页。
  const screen = page === MAIN_PAGES_LABELS.DATA ? (hasData ? 'table' : 'landing') : view
  const ready = useDeferredValue(screen, 'landing')
  const waiting = ready !== screen
  const [activated, activate] = useState(false)
  if (!activated && (ready !== 'landing' || showAI !== null)) activate(true)
  const [drawerWidth, setDrawerWidth] = useState(680)
  const showTable = !waiting && screen === 'table'
  const Page = showTable ? PreviewData : sections[page][0]
  const dataset = useData((s) => s.dataset)
  const revision = useData((s) => s.revision)
  // AI助手可以在当前页面修改数据。重置旧分析视图，避免沿用上次的变量或结果。
  const analysis = page === MAIN_PAGES_LABELS.PLOTS || page === MAIN_PAGES_LABELS.STATISTICS
  useEffect(watchTheme, [])
  useEffect(() => {
    const tagline = tr(
      '运行在浏览器内的高性能统计软件',
      'High-performance statistical software for your browser',
    )
    document.title = screen === 'landing' ? 'PsychPen' : 'PsychPen · ' + menuName(page, lang)
    const description = document.querySelector<HTMLMetaElement>('meta[name=description]')
    if (description) description.content = 'PsychPen · ' + tagline
  }, [page, screen, lang, tr])
  const content = (
    <>
      <div className="app-shell bg">
        <header
          className="site-header"
          data-view={showTable ? 'table' : page === '数据' ? 'landing' : 'method'}
        >
          {showTable ? <DataSummary /> : <MethodPicker key={page} />}
          <Menu openAssistant={() => setShowAI(true)} />
          {showTable && <DataActions />}
        </header>
        <main key={view} className="workspace-body" aria-label={menuName(page, lang)}>
          {waiting ? (
            <Activity label={tr('正在加载{0}工作区', 'Loading {0}', menuName(page, lang))} />
          ) : (
            <Page key={analysis ? revision : page} />
          )}
        </main>
      </div>
      {showAI !== null && (
        <Suspense
          fallback={
            <div className="runtime-status">
              <Activity variant="inline" label={tr('正在打开 AI 助手', 'Opening AI assistant')} />
            </div>
          }
        >
          <Drawer
            title={
              <span className="drawer-title">
                <BotMessageSquare size={18} aria-hidden />
                {tr('AI 助手', 'AI assistant')}
              </span>
            }
            closeIcon={<X size={18} aria-hidden />}
            closable={{ placement: 'end' }}
            open={showAI}
            onClose={() => setShowAI(false)}
            size={drawerWidth}
            styles={{ wrapper: { maxWidth: '100vw' }, body: { padding: 0 } }}
            resizable={{
              onResize: (w) => setDrawerWidth(Math.max(320, Math.min(window.innerWidth, w))),
            }}
          >
            <Suspense
              fallback={<Activity label={tr('正在加载 AI 助手', 'Loading AI assistant')} />}
            >
              <AI key={dataset} close={() => setShowAI(false)} />
            </Suspense>
          </Drawer>
        </Suspense>
      )}
    </>
  )
  return (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      resetKeys={[page]}
      onReset={() => {
        navigate('数据')
        setShowAI(false)
      }}
    >
      <Suspense
        fallback={
          <div className="bg h-full">
            <Activity label={tr('正在加载工作区', 'Loading workspace')} />
          </div>
        }
      >
        {activated ? <Controls>{content}</Controls> : content}
      </Suspense>
    </ErrorBoundary>
  )
}
