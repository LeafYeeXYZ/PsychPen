import {
  X,
  BotMessageSquare,
  ChartNoAxesCombined,
  ChartScatter,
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
import { PlotsView } from './components/views/PlotsView'
import { ToolsView } from './components/views/ToolsView'
import { VariableView } from './components/views/VariableView'
import { Activity } from './components/widgets/Activity'
import { useData } from './hooks/useData'
import { useNav, MAIN_PAGES_LABELS } from './hooks/useNav'
import { useStates, watchTheme } from './hooks/useStates'
import { closeR } from './lib/calculates/r/runtime'

const Controls = lazy(() => import('./components/views/Controls'))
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
  const dark = useStates((s) => s.isDarkMode)
  const toggle = useStates((s) => s.toggleTheme)
  const hasData = useData((s) => Boolean(s.data))
  const disabled = useStates((s) => s.disabled)
  const page = useNav((s) => s.activeMainPage)
  const navigate = useNav((s) => s.setMainPage)
  const modeTitle = dark ? '切换到浅色主题' : '切换到深色主题'
  return (
    <nav aria-label="主导航" className="nav-bar-group">
      <button
        className="header-control header-icon"
        aria-label={modeTitle}
        title={modeTitle}
        onClick={toggle}
      >
        {dark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <div className="nav-tabs">
        {Object.values(MAIN_PAGES_LABELS).map((label) => {
          const Icon = sections[label][1]
          const locked =
            !hasData && label !== MAIN_PAGES_LABELS.DATA && label !== MAIN_PAGES_LABELS.TOOLS
          return (
            <button
              key={label}
              aria-label={label}
              aria-current={page === label ? 'page' : undefined}
              title={locked ? '导入数据后使用' + label : label}
              aria-disabled={locked || disabled}
              onClick={() => {
                if (!locked && !disabled) navigate(label)
              }}
              className="header-control nav-tab"
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>
      <button
        className="header-control nav-assistant"
        disabled={disabled}
        onClick={openAssistant}
        title="AI助手"
        aria-label="AI助手"
      >
        <BotMessageSquare size={16} />
        <span>AI助手</span>
      </button>
    </nav>
  )
}

function ErrorFallback({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <div role="alert" className="grid h-full place-content-center gap-4 p-6 text-center">
      <h1>页面加载失败</h1>
      <p>{error instanceof Error ? error.message : '发生未知错误'}</p>
      <button className="paper-button" onClick={resetErrorBoundary}>
        返回数据
      </button>
      <a href="https://github.com/LeafYeeXYZ/PsychPen/issues" target="_blank" rel="noreferrer">
        反馈问题
      </a>
    </div>
  )
}

export function App() {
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
    window.addEventListener('pagehide', closeR)
    const unsubscribe = useData.subscribe((next, prev) => {
      if (next.dataset !== prev.dataset) closeR()
    })
    return () => {
      unsubscribe()
      window.removeEventListener('pagehide', closeR)
      closeR()
    }
  }, [])
  useEffect(() => {
    document.title =
      'PsychPen · ' + (hasData || page !== '数据' ? page : '运行在浏览器内的高性能统计软件')
  }, [page, hasData])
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
        <main key={view} className="workspace-body" aria-label={view}>
          {waiting ? (
            <Activity label={`正在加载${page}工作区`} />
          ) : (
            <Page key={analysis ? revision : page} />
          )}
        </main>
      </div>
      {showAI !== null && (
        <Suspense
          fallback={
            <div className="runtime-status">
              <Activity variant="inline" label="正在打开 AI 助手" />
            </div>
          }
        >
          <Drawer
            title={
              <span className="drawer-title">
                <BotMessageSquare size={18} aria-hidden />
                AI 助手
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
            <Suspense fallback={<Activity label="正在加载 AI 助手" />}>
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
            <Activity label="正在加载工作区" />
          </div>
        }
      >
        {activated ? <Controls>{content}</Controls> : content}
      </Suspense>
    </ErrorBoundary>
  )
}
