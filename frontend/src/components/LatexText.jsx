import { InlineMath } from 'react-katex'
import 'katex/dist/katex.min.css'

/**
 * Renders plain text with optional $...$ inline KaTeX via react-katex (e.g. $(CH_{3})_3C^+$).
 */
export default function LatexText({ text, className = '' }) {
  if (text == null || text === '') return null
  const raw = String(text)
  const segments = raw.split(/(\$[^$]+\$)/g)
  return (
    <span className={className}>
      {segments.map((part, i) => {
        if (part.startsWith('$') && part.endsWith('$')) {
          const tex = part.slice(1, -1).trim()
          return (
            <InlineMath
              key={i}
              math={tex}
              renderError={(err) => (
                <span className="text-amber-800 text-sm" title={err.message}>
                  {part}
                </span>
              )}
            />
          )
        }
        return <span key={i}>{part}</span>
      })}
    </span>
  )
}
