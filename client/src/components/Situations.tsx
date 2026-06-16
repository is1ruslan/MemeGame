import type { Session } from '../protocol'

type SituationsProps = { session: Session | null }

export default function Situations({ session }: SituationsProps) {
  return (
    <div className="mx-auto d-flex align-items-center justify-content-center">
      <div className="card text-black bg-warning m-3">
        <div className="situation card-body d-flex align-items-center text-center">
          <p className="card-text">{session?.currentSituation}</p>
        </div>
      </div>
    </div>
  )
}
