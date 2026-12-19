import { Input, Switch, Checkbox } from 'antd'
import { ArrowUpRight, KeyRound } from 'lucide-react'
import { useState } from 'react'

import { isLocalOllama, localOllama, useAssistant } from '../../hooks/useAssistant'
import { useStates } from '../../hooks/useStates'

const providers = [
  {
    name: 'Ollama（本机）',
    url: localOllama.endpoint,
    example: localOllama.model,
  },
  {
    name: 'DeepSeek',
    url: 'https://api.deepseek.com/v1',
    key: 'https://platform.deepseek.com/api_keys',
    example: 'deepseek-chat',
  },
  {
    name: '硅基流动',
    url: 'https://api.siliconflow.cn/v1',
    key: 'https://cloud.siliconflow.cn/account/ak',
    example: 'Pro/deepseek-ai/DeepSeek-V3.2-Exp',
  },
  {
    name: '阿里云百炼',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    key: 'https://bailian.console.aliyun.com/?apiKey=1#/api-key',
    example: 'qwen-max',
  },
  {
    name: 'OpenAI',
    url: 'https://api.openai.com/v1',
    key: 'https://platform.openai.com/api-keys',
    example: 'gpt-5.1',
  },
]

function findProvider(endpoint: string) {
  const url = isLocalOllama(endpoint) ? localOllama.endpoint : endpoint
  return providers.find((p) => p.url === url)
}

export function ConfigAI({ onSaved }: { onSaved: () => void }) {
  const { settings, save } = useAssistant()
  const [form, setForm] = useState(settings)
  const [error, setError] = useState('')
  const message = useStates((s) => s.messageApi)
  const provider = findProvider(form.endpoint)
  const local = isLocalOllama(form.endpoint)
  function changeEndpoint(endpoint: string) {
    const changedOrigin =
      !URL.canParse(form.endpoint) ||
      !URL.canParse(endpoint) ||
      new URL(endpoint).origin !== new URL(form.endpoint).origin
    const useExample = !form.model || form.model === provider?.example
    setForm({
      ...form,
      endpoint,
      model: useExample ? (findProvider(endpoint)?.example ?? '') : form.model,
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
          message?.success(form.enabled ? '已保存 AI设置' : '已关闭 AI 辅助分析')
          setError('')
          onSaved()
        } catch (e) {
          setError(e instanceof Error ? e.message : '保存失败')
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <strong>启用 AI 辅助分析</strong>
        <Switch
          aria-label="启用 AI 辅助分析"
          checked={form.enabled}
          onChange={(enabled) => setForm({ ...form, enabled })}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor="ai-endpoint">接口地址</label>
        <div className="flex flex-wrap gap-2">
          {providers.map((p) => (
            <button
              type="button"
              key={p.url}
              className="bd agent-small"
              aria-pressed={provider === p}
              onClick={() => changeEndpoint(p.url)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <Input
          id="ai-endpoint"
          value={form.endpoint}
          onChange={(event) => changeEndpoint(event.target.value)}
          placeholder="OpenAI 兼容接口的 base URL"
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      {local && !form.apiKey ? (
        <p className="agent-hint">请先在本机启动 Ollama 并安装所选模型。本机连接无需密钥。</p>
      ) : (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ai-key">API 密钥</label>
            {provider?.key && (
              <a
                className="inline-flex items-center gap-1 text-xs"
                href={provider.key}
                target="_blank"
                rel="noreferrer"
              >
                <KeyRound size={12} />
                获取密钥
                <ArrowUpRight size={12} />
              </a>
            )}
          </div>
          <Input.Password
            id="ai-key"
            value={form.apiKey}
            autoComplete="off"
            placeholder="输入服务商提供的密钥"
            onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
          />
          <Checkbox
            checked={form.remember}
            onChange={(e) => setForm({ ...form, remember: e.target.checked })}
          >
            在此浏览器记住密钥（明文保存在本机）
          </Checkbox>
        </div>
      )}
      <div className="grid gap-2">
        <label htmlFor="ai-model">模型名称</label>
        <Input
          id="ai-model"
          value={form.model}
          placeholder="支持流式输出和工具调用的模型 ID"
          onChange={(e) => setForm({ ...form, model: e.target.value })}
          spellCheck={false}
        />
      </div>
      <p className="agent-hint">
        发送消息时，浏览器会将对话、当前页面、变量名和摘要、缺失值和插值设置、筛选条件及相关工具结果直接发给所选服务商。结果可能含分组名称、统计报告和绘图参数。请先去除敏感信息，并留意服务商的收费和隐私条款。更换接口、模型或密钥会清空当前对话。
      </p>
      {error && (
        <p role="alert" className="text-red-600 dark:text-red-300">
          {error}
        </p>
      )}
      <button type="submit" className="paper-button primary">
        保存设置
      </button>
    </form>
  )
}
