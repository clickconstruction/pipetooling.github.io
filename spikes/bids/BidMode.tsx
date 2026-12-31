import { Sparkles, UserRound } from 'lucide-react'
import './mode.css'

export function BidMode({
  human,
  onChange,
}: {
  human: boolean
  onChange: (human: boolean) => void
}) {
  return (
    <div className="bidModes" role="group" aria-label="Bid mode">
      <button type="button" aria-pressed={human} onClick={() => onChange(true)}>
        <UserRound /> Human
      </button>
      <button
        type="button"
        aria-pressed={!human}
        onClick={() => onChange(false)}
      >
        <Sparkles /> AI mode
      </button>
    </div>
  )
}

export function HumanModeSwitch() {
  return (
    <BidMode
      human
      onChange={(human) => {
        const frame = window.frameElement as
          | (Element & { selectBidMode?: (value: boolean) => void })
          | null
        frame?.selectBidMode?.(human)
      }}
    />
  )
}
