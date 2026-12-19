import { Tag } from 'antd'

const token =
  /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|:::.+?:::|Math\.\w+|(?:\d*\.?\d+)(?:[eE][+-]?\d+)?|\w+|===|!==|==|!=|>=|<=|\*\*|&&|\|\||\?\?|\S/g

function tokenColor(text: string) {
  if (text.startsWith(':::')) return 'blue'
  if (text === '(' || text === ')') return 'green'
  if (/^[a-z]/i.test(text)) return 'purple'
  if (/^[+*/%!=<>&|?:-]/.test(text)) return 'orange'
  return 'default'
}

export function Expression({ value }: { value: string }) {
  return (
    <div className="formula-tokens" aria-label={value}>
      {Array.from(value.matchAll(token), (match) => {
        const [text] = match
        const color = tokenColor(text)
        return (
          <Tag key={match.index} color={color} variant="outlined">
            {color === 'blue' ? text.slice(3, -3) : text}
          </Tag>
        )
      })}
    </div>
  )
}
