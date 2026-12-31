import type { ReactNode } from 'react'
import { ArrowUp, Clock3 } from 'lucide-react'

type Props = {
  name: string
  subtitle: string
  due: string
  back: () => void
  status: ReactNode
  next?: ReactNode
  edit?: ReactNode
}

export function BidDetailHeader({
  name,
  subtitle,
  due,
  back,
  status,
  next,
  edit,
}: Props) {
  return (
    <header className="bidDetailHeader">
      <div className="bidNav">
        <button
          className="link backToBoard"
          aria-label="Back to board"
          onClick={back}
        >
          <ArrowUp aria-hidden="true" />
          <span className="backLabel">Back to board</span>
        </button>
        {status}
        {next}
      </div>
      <h2>{name}</h2>
      <div className="bidInfo">
        <span className="subtitle">{subtitle}</span>
        <span className="due">
          <Clock3 aria-hidden="true" />
          {due}
        </span>
        {edit}
      </div>
    </header>
  )
}
