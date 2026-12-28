import { ConfigProvider, message, theme } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, type ReactNode } from 'react'

import '../../styles/chill.css'
import '../../styles/plots.css'
import { useLanguage } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'

export default function Controls({ children }: { children: ReactNode }) {
  const english = useLanguage() === 'en'
  const dark = useStates((s) => s.isDarkMode)
  const setMessage = useStates((s) => s.setMessageApi)
  const [api, holder] = message.useMessage({ top: 72 })
  useEffect(() => {
    setMessage(api)
    return () => setMessage(null)
  }, [api, setMessage])
  return (
    <ConfigProvider
      locale={english ? enUS : zhCN}
      button={{ autoInsertSpace: false }}
      form={{ colon: false, scrollToFirstError: { block: 'nearest', focus: true } }}
      renderEmpty={() => (
        <div className="empty-choice">{english ? 'No options' : '没有可选项'}</div>
      )}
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
      {children}
      {holder}
    </ConfigProvider>
  )
}
