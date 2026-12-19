const bars = [
  { x: 88, y: 132, height: 24, color: '#93c5fd' },
  { x: 120, y: 117, height: 42, color: '#60a5fa' },
  { x: 152, y: 102, height: 64, color: '#3b82f6' },
  { x: 184, y: 87, height: 38, color: '#93c5fd' },
]

export function GraphPaper() {
  return (
    <svg
      className="graph-paper"
      viewBox="0 0 360 220"
      fill="none"
      stroke="#172554"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="paper-grid"
          width="15"
          height="15"
          patternUnits="userSpaceOnUse"
          patternTransform="matrix(1 .47 -1 .47 0 0)"
        >
          <path d="M15 0H0V15" stroke="#adc9f3" strokeWidth=".8" />
        </pattern>
        <path id="star" d="M0 -9Q1 -1 8 0Q1 1 0 9Q-1 1 -8 0Q-1 -1 0 -9Z" />
      </defs>
      <g stroke="currentColor" strokeWidth="1.5">
        <path d="M33 99C-27 139 58 172 168 151S384 73 308 59" strokeDasharray="3 6" opacity=".6" />
        <use href="#star" x="59" y="65" fill="#facc64" />
        <use href="#star" x="308" y="132" fill="#facc64" />
        <use href="#star" transform="translate(228 26) scale(.65)" />
        <circle cx="92" cy="42" r="3" />
        <circle cx="37" cy="164" r="2" fill="currentColor" />
        <circle cx="277" cy="178" r="3" fill="#93c5fd" />
        <path d="M106 185h8m-4-4v8M321 91h7m-3.5-3.5v7" />
      </g>
      <ellipse cx="179" cy="190" rx="80" ry="6" fill="#5175c3" opacity=".16" stroke="none" />
      <path d="M51 129l109-51 121 57v9l-109 51-121-57z" fill="#5279bf" />
      <path d="M51 125l109-51 121 57v8l-109 51-121-57z" fill="#c2d9fa" />
      <path d="M172 182v8M51 125l109-51 121 57-109 51z" fill="#fff" />
      <path d="m51 125 109-51 121 57-109 51z" fill="url(#paper-grid)" />
      <path d="M77 125l97 46m-74-34 109-51" strokeWidth="1.5" />
      <g transform="translate(-7 -4)">
        {bars.map(({ x, y, height, color }) => (
          <g key={x} transform={'translate(' + x + ' ' + y + ')'}>
            <path d="M0 0l14 7 30-14-15-7z" fill="#365995" stroke="none" opacity=".18" />
            <path d={'M0 0l14 7V' + (7 - height) + 'l-14-7Z'} fill={color} />
            <path d={'M14 7l15-7v-' + height + 'l-15 7Z'} fill="#2854a9" />
            <path d={'M0 -' + height + 'l15-7 14 7-15 7Z'} fill="#e0efff" />
          </g>
        ))}
      </g>
      <path d="M112 137c54 6 35-75 88-57" stroke="#172554" strokeWidth="2.5" />
      <circle cx="112" cy="137" r="3.5" fill="#ffda72" />
      <circle cx="159" cy="108" r="4" fill="#ffda72" />
      <circle cx="200" cy="80" r="3.5" fill="#ffda72" />
      <path d="m136 148 19 9m-11-14 29 14m-2 7 8 4" strokeWidth="1.5" />
      <path d="M189 144 225 134l18 2-42 16Z" fill="#3157ad" stroke="none" opacity=".17" />
      <g className="fountain-pen" transform="translate(190 143) rotate(-46)">
        <path d="m0 0 28-13 17 3v20l-17 3Z" fill="#fff1b6" />
        <path d="M0 0h24" />
        <circle cx="24" r="3" fill="#172554" />
        <path d="M40-10h94q12 0 12 10t-12 10H40z" fill="#407cd9" />
        <path d="M43 4h101q-1 6-11 6H43" fill="#254898" stroke="none" />
        <path d="M92-12h41q14 0 14 12t-14 12H92z" fill="#a8d3ff" />
        <path d="M92 6h52q-3 6-11 6H92" fill="#5185d1" stroke="none" />
        <path d="M39-11h7v22h-7zM91-13h7v26h-7zM109 -8h26v4h-26z" fill="#ffda72" />
        <path d="M52-6h32" stroke="#e0f2fe" strokeWidth="2.5" />
      </g>
    </svg>
  )
}
