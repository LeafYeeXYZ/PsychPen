export function call(name: string, input: unknown = {}, id = name) {
  return { type: 'function_call' as const, call_id: id, name, arguments: JSON.stringify(input) }
}

export function completedResponse(
  text: string,
  calls: ReturnType<typeof call>[] = [],
  inputTokens?: number,
  cachedTokens?: number,
  id?: string,
) {
  const output: unknown[] = []
  if (text)
    output.push({
      type: 'message',
      status: 'completed',
      role: 'assistant',
      content: [{ type: 'output_text', text }],
    })
  output.push(...calls)
  const usage =
    inputTokens === undefined
      ? undefined
      : {
          input_tokens: inputTokens,
          input_tokens_details: { cached_tokens: cachedTokens },
          output_tokens: 10,
        }
  const event = {
    type: 'response.completed',
    response: { id, status: 'completed', output, usage },
  }
  return new Response('event: response.completed\ndata: ' + JSON.stringify(event) + '\n\n')
}

export interface SentRequest {
  model: string
  instructions: string
  tools: unknown
  tool_choice?: string
  input: {
    role?: string
    content?: string
    type?: string
    call_id?: string
    output?: string
  }[]
}
