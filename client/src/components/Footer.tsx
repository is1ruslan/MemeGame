import { ReactComponent as GitHub } from '../assets/icons/github.svg'
import { ReactComponent as Linkedin } from '../assets/icons/linkedin.svg'
import type { Session } from '../protocol'

type FooterProps = {
  session: Session | null
  onLeave: () => void
  onVoteStop: () => void
  countUsers: number
  onShare: () => void
}

export default function Footer({ session, onLeave, onVoteStop, countUsers, onShare }: FooterProps) {
  return (
    <footer>
      <div className='bottom-buttons'>
        <button className='btn btn-warning' onClick={onLeave}>
          Выйти
        </button>
        <button className='btn btn-warning' onClick={onVoteStop}>
          {`Остановить игру ${session?.stopGameVotes?.length}/${countUsers}`}
        </button>
        <button className='btn btn-warning' onClick={onShare}>
          Поделиться
        </button>
      </div>

      <div className='contacts'>
        <h4><a href='https://t.me/isruslan' target="_blank">prod by isruslan⠀</a></h4>
        <div className="contact-icons">
          <a href="https://www.linkedin.com/in/isruslan1/" target="_blank" aria-label="linkedin">
            <Linkedin />
          </a>
          <a href="https://github.com/is1ruslan" target="_blank" aria-label="github">
            <GitHub />
          </a>
        </div>
      </div>
    </footer>
  )
}
