import { ConfigProvider, message, theme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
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
import { lazy, Suspense, useEffect, useState } from 'react'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'

import { DataViewElement } from './components/views/DataView'
import { MethodPicker } from './components/views/MethodPicker'
import { PlotsView } from './components/views/PlotsView'
import { StatisticsView } from './components/views/StatisticsView'
import { ToolsView } from './components/views/ToolsView'
import { VariableView } from './components/views/VariableView'
import { Activity } from './components/widgets/Activity'
import { useData } from './hooks/useData'
import { useNav, MAIN_PAGES_LABELS } from './hooks/useNav'
import { useStates, watchTheme } from './hooks/useStates'
import { closeR } from './lib/calculates/r/runtime'

const Drawer = lazy(() => import('antd/es/drawer'))
const AI = lazy(() => import('./components/assistant/AI').then((m) => ({ default: m.AI })))
const DataSummary = lazy(() =>
  import('./components/data/DataBar').then((m) => ({ default: m.DataSummary })),
)
const DataActions = lazy(() =>
  import('./components/data/DataBar').then((m) => ({ default: m.DataActions })),
)
const sections = {
  [MAIN_PAGES_LABELS.DATA]: [DataViewElement, Table2],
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
  const dark = useStates((s) => s.isDarkMode)
  const hasData = useData((s) => Boolean(s.data))
  const setMessage = useStates((s) => s.setMessageApi)
  const [api, holder] = message.useMessage({ top: 72 })
  const page = useNav((s) => s.activeMainPage)
  const view = useNav((s) => s.currentPageInfo())
  const navigate = useNav((s) => s.setMainPage)
  const [showAI, setShowAI] = useState<boolean | null>(null)
  const [drawerWidth, setDrawerWidth] = useState(680)
  const Page = sections[page][0]
  const showTable = page === MAIN_PAGES_LABELS.DATA && hasData
  const dataset = useData((s) => s.dataset)
  const revision = useData((s) => s.revision)
  // AI助手可以在当前页面修改数据。重置旧分析视图，避免沿用上次的变量或结果。
  const analysis = page === MAIN_PAGES_LABELS.PLOTS || page === MAIN_PAGES_LABELS.STATISTICS
  useEffect(() => {
    setMessage(api)
    return () => setMessage(null)
  }, [api, setMessage])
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
      'PsychPen · ' + (hasData || page !== '数据' ? page : '在线统计分析与数据可视化')
  }, [page, hasData])
  return (
    <ConfigProvider
      locale={zhCN}
      button={{ autoInsertSpace: false }}
      form={{ colon: false, scrollToFirstError: { block: 'nearest', focus: true } }}
      renderEmpty={() => <div className="empty-choice">没有可选项</div>}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          fontFamily: 'var(--font-sans)',
          fontFamilyCode: 'var(--font-sans)',
          borderRadius: 0,
          controlHeight: 36,
          lineHeight: 1.55,
          colorTextSecondary: dark ? '#cbd5e1' : '#475569',
          colorIcon: dark ? '#cbd5e1' : '#475569',
          colorTextDisabled: dark ? '#94a3b8' : '#64748b',
          colorBgContainerDisabled: dark ? '#111c32' : '#f1f5f9',
          colorPrimaryBg: dark ? '#1e293b' : '#eff6ff',
          colorFillAlter: dark ? '#1e293b' : '#f1f5f9',
          colorSplit: dark ? '#475569' : '#cbd5e1',
          boxShadowSecondary: '0 6px 22px rgb(15 23 42 / 0.12)',
          boxShadow: '0 6px 22px rgb(15 23 42 / 0.12)',
          colorPrimary: dark ? '#93c5fd' : '#1e40af',
          colorTextLightSolid: dark ? '#020617' : '#ffffff',
          colorTextPlaceholder: dark ? '#94a3b8' : '#64748b',
          colorText: dark ? '#eff6ff' : '#172554',
          colorBorder: dark ? '#64748b' : '#94a3b8',
          colorBgContainer: dark ? '#0f172a' : '#ffffff',
          colorBgElevated: dark ? '#0f172a' : '#fff',
          colorBgLayout: dark ? '#020617' : '#fff',
        },
        components: {
          Form: { itemMarginBottom: 18, verticalLabelPadding: '0 0 6px' },
          Select: {
            optionSelectedBg: dark ? '#1e293b' : '#eff6ff',
            optionActiveBg: dark ? '#20314c' : '#f1f5f9',
            optionSelectedColor: dark ? '#93c5fd' : '#1e40af',
            multipleItemBg: dark ? '#1e293b' : '#eff6ff',
          },
          Button: { defaultShadow: 'none', primaryShadow: 'none', dangerShadow: 'none' },
          Radio: {
            buttonSolidCheckedBg: dark ? '#1e293b' : '#eff6ff',
            buttonSolidCheckedColor: dark ? '#93c5fd' : '#1e40af',
            buttonSolidCheckedHoverBg: dark ? '#263755' : '#dbeafe',
            buttonSolidCheckedActiveBg: dark ? '#263755' : '#dbeafe',
          },
        },
      }}
    >
      <ErrorBoundary
        FallbackComponent={ErrorFallback}
        resetKeys={[page]}
        onReset={() => {
          navigate('数据')
          setShowAI(false)
        }}
      >
        <div className="app-shell bg">
          <header
            className="site-header"
            data-view={showTable ? 'table' : page === '数据' ? 'landing' : 'method'}
          >
            <Suspense fallback={<Activity label="正在读取数据" variant="inline" />}>
              {showTable ? <DataSummary /> : <MethodPicker key={page} />}
            </Suspense>
            <Menu openAssistant={() => setShowAI(true)} />
            {showTable && (
              <Suspense fallback={null}>
                <DataActions />
              </Suspense>
            )}
          </header>
          <main key={view} className="workspace-body" aria-label={view}>
            <Suspense fallback={<Activity label={`正在加载${page}工作区`} />}>
              <Page key={analysis ? revision : page} />
            </Suspense>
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
        {holder}
      </ErrorBoundary>
    </ConfigProvider>
  )
}
