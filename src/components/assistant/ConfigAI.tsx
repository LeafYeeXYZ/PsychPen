import { ArrowUpRight, KeyRound, Save } from 'lucide-react'
import { useState } from 'react'

import { providers, findProvider, modelEfforts, type Effort } from '../../agent/providers'
import { useAssistant } from '../../hooks/useAssistant'
import { useText } from '../../hooks/useLanguage'
import { Checkbox, Input, Switch } from '../controls/Inputs'
import { notify } from '../controls/notify'
import { Select } from '../controls/Select'

export function ConfigAI({ onSaved }: { onSaved: () => void }) {
  const tr = useText()

  const { settings, save } = useAssistant()
  const [form, setForm] = useState(settings)
  const [error, setError] = useState('')
  const provider = findProvider(form.endpoint)
  const labels: Record<Effort, string> = {
    default: tr('默认', 'Default'),
    none: tr('关闭', 'None'),
    minimal: tr('极低', 'Minimal'),
    low: tr('低', 'Low'),
    medium: tr('中', 'Medium'),
    high: tr('高', 'High'),
    xhigh: tr('极高', 'Extra high'),
    max: tr('最高', 'Max'),
  }
  function modelSettings(endpoint: string, model: string) {
    const effort = modelEfforts(endpoint, model).includes(form.effort) ? form.effort : 'default'
    return { endpoint, model, effort }
  }
  function changeEndpoint(endpoint: string, preset?: string) {
    const changedOrigin =
      !URL.canParse(form.endpoint) ||
      !URL.canParse(endpoint) ||
      new URL(endpoint).origin !== new URL(form.endpoint).origin
    const useExample = !form.model || form.model === provider?.example
    setForm({
      ...form,
      ...modelSettings(
        endpoint,
        preset ?? (useExample ? (findProvider(endpoint)?.example ?? '') : form.model),
      ),
      apiKey: changedOrigin ? '' : form.apiKey,
      remember: changedOrigin ? false : form.remember,
    })
  }
  return (
    <form
      className="agent-settings"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault()
        try {
          save(form)
          notify.success(
            form.enabled
              ? tr('已保存 AI 设置', 'Assistant settings saved')
              : tr('已关闭 AI 辅助分析', 'Assistant turned off'),
          )
          setError('')
          onSaved()
        } catch (e) {
          setError(e instanceof Error ? e.message : tr('保存失败', 'Could not save settings.'))
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <strong>{tr('启用 AI 辅助分析', 'Enable AI assistant')}</strong>
        <Switch
          aria-label={tr('启用 AI 辅助分析', 'Enable AI assistant')}
          checked={form.enabled}
          onChange={(enabled) => setForm({ ...form, enabled })}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor="ai-endpoint">{tr('接口地址', 'Base URL')}</label>
        <div className="agent-providers">
          {providers.map((p) => (
            <button
              type="button"
              key={p.url}
              className="agent-small"
              aria-pressed={provider === p}
              onClick={() => changeEndpoint(p.url, p.example)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <Input
          id="ai-endpoint"
          value={form.endpoint}
          onChange={(event) => changeEndpoint(event.target.value)}
          placeholder={tr('OpenAI 兼容接口的 base URL', 'OpenAI-compatible base URL')}
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="ai-key">{tr('API 密钥', 'API key')}</label>
          {provider?.key && (
            <a
              className="inline-flex items-center gap-1 text-xs"
              href={provider.key}
              target="_blank"
              rel="noreferrer"
            >
              <KeyRound size={12} />
              {tr('获取密钥', 'Get a key')}
              <ArrowUpRight size={12} />
            </a>
          )}
        </div>
        <Input
          type="password"
          id="ai-key"
          value={form.apiKey}
          autoComplete="off"
          placeholder={tr('输入服务商提供的密钥', 'Enter API key')}
          onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
        />
        <Checkbox
          checked={form.remember}
          onChange={(e) => setForm({ ...form, remember: e.target.checked })}
        >
          {tr(
            '在此浏览器记住密钥（明文保存在本机）',
            'Remember key on this device (stored as plain text)',
          )}
        </Checkbox>
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="ai-model">
            {tr('模型ID和推理强度', 'Model ID and reasoning effort')}
          </label>
          {provider && provider.example !== form.model && (
            <button
              type="button"
              className="agent-small text-xs"
              onClick={() =>
                setForm({ ...form, ...modelSettings(form.endpoint, provider.example) })
              }
            >
              {tr('使用', 'Use')} {provider.example}
            </button>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 max-[22rem]:grid-cols-1">
          <Input
            id="ai-model"
            value={form.model}
            placeholder={tr(
              '支持流式输出和工具调用的模型 ID',
              'Model ID with streaming and tool support',
            )}
            onChange={(e) => setForm({ ...form, ...modelSettings(form.endpoint, e.target.value) })}
            spellCheck={false}
          />
          <Select
            aria-label={tr('推理强度', 'Reasoning effort')}
            value={form.effort}
            options={modelEfforts(form.endpoint, form.model).map((value) => ({
              value,
              label: labels[value],
            }))}
            onChange={(effort) => setForm({ ...form, effort })}
          />
        </div>
      </div>
      <p className="agent-hint agent-privacy">
        {tr(
          '浏览器向所选服务发送对话、当前页面及变量摘要、数据设置、筛选和工具结果。更换接口、模型或密钥会清空对话',
          'Your provider receives the chat, current page and variable summaries, settings, filters and tool results. Changing the URL, model or key clears the chat.',
        )}
      </p>
      {error && (
        <p role="alert" className="text-red-600 dark:text-red-300">
          {error}
        </p>
      )}
      <button type="submit" className="action-button primary">
        <Save size={16} aria-hidden />
        {tr('保存设置', 'Save settings')}
      </button>
    </form>
  )
}
