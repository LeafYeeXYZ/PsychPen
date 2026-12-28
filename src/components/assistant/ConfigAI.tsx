import { Input, Switch, Checkbox } from 'antd'
import { ArrowUpRight, KeyRound, Save } from 'lucide-react'
import { useState } from 'react'

import { providers, findProvider, isLocalOllama } from '../../agent/providers'
import { useAssistant } from '../../hooks/useAssistant'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'

export function ConfigAI({ onSaved }: { onSaved: () => void }) {
  const tr = useText()

  const { settings, save } = useAssistant()
  const [form, setForm] = useState(settings)
  const [error, setError] = useState('')
  const message = useStates((s) => s.messageApi)
  const provider = findProvider(form.endpoint)
  const local = isLocalOllama(form.endpoint)
  function changeEndpoint(endpoint: string, preset?: string) {
    const changedOrigin =
      !URL.canParse(form.endpoint) ||
      !URL.canParse(endpoint) ||
      new URL(endpoint).origin !== new URL(form.endpoint).origin
    const useExample = !form.model || form.model === provider?.example
    setForm({
      ...form,
      endpoint,
      model: preset ?? (useExample ? (findProvider(endpoint)?.example ?? '') : form.model),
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
          message?.success(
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
      {local && !form.apiKey ? (
        <p className="agent-hint">
          {tr(
            '请先在本机启动 Ollama 并安装所选模型。本机连接无需密钥',
            'Start Ollama and install the model locally. No key required.',
          )}
        </p>
      ) : (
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
          <Input.Password
            id="ai-key"
            value={form.apiKey}
            autoComplete="off"
            placeholder={tr('输入服务商提供的密钥', 'Enter your provider’s key')}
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
      )}
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="ai-model">{tr('模型名称', 'Model name')}</label>
          {provider && provider.example !== form.model && (
            <button
              type="button"
              className="agent-small text-xs"
              onClick={() => setForm({ ...form, model: provider.example })}
            >
              {tr('使用', 'Use')} {provider.example}
            </button>
          )}
        </div>
        <Input
          id="ai-model"
          value={form.model}
          placeholder={tr(
            '支持流式输出和工具调用的模型 ID',
            'Model ID with streaming and tool support',
          )}
          onChange={(e) => setForm({ ...form, model: e.target.value })}
          spellCheck={false}
        />
      </div>
      <p className="agent-hint agent-privacy">
        {tr(
          '浏览器直连所选服务商，按分享设置发送对话、页面、变量摘要、缺失与插值设置、筛选条件和工具结果。结果可含组名、报告和绘图参数。费用和隐私条款由服务商决定。切换接口、模型或密钥会清空对话',
          'Your browser sends chat, page details, shared variable summaries, data settings, filters and tool results to your provider. Results may include group names, reports and plot settings. Check the provider’s fees and privacy terms. Changing the endpoint, model or key clears this chat.',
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
