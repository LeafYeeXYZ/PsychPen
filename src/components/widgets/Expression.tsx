const token =
  /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|:::.+?:::|Math\.\w+|(?:\d*\.?\d+)(?:[eE][+-]?\d+)?|\w+|===|!==|==|!=|>=|<=|\*\*|&&|\|\||\?\?|\S/g

function tokenType(text: string) {
  if (text.startsWith(':::')) return 'column'
  if (text === '(' || text === ')') return 'bracket'
  if (/^[a-z]/i.test(text)) return 'function'
  if (/^[+*/%!=<>&|?:-]/.test(text)) return 'operator'
  return 'default'
}

export function Expression({ value }: { value: string }) {
  return (
    <div className="formula-tokens" aria-label={value}>
      {Array.from(value.matchAll(token), (match) => {
        const [text] = match
        const kind = tokenType(text)
        return (
          <code key={match.index} data-token={kind}>
            {kind === 'column' ? text.slice(3, -3) : text}
          </code>
        )
      })}
    </div>
  )
}
