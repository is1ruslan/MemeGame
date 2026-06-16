import { useRef, useState } from 'react'
import { Modal, Button } from 'react-bootstrap'
import { ReactComponent as ShareIcon } from '../assets/icons/share-apple.svg'

type EntryModalProps = {
  show: boolean
  roomId: string
  rememberedNickname: string | null
  roomLink: string
  onShare: () => void
  onEnter: (nickname: string) => void          // join (new or typed)
  onContinue: (nickname: string) => void        // resume remembered nickname
}

export default function EntryModal({
  show, rememberedNickname, roomLink, onShare, onEnter, onContinue,
}: EntryModalProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [useNew, setUseNew] = useState(rememberedNickname === null)

  const enter = () => {
    const value = inputRef.current?.value?.trim()
    onEnter(value && value.length > 0 ? value : `Anon${Math.round(Math.random() * 1000)}`)
  }

  return (
    <Modal className="modal" centered show={show} onHide={() => {}}>
      <Modal.Header className="centered-modal">
        <Modal.Title>Пиши ник сюда</Modal.Title>
      </Modal.Header>
      <Modal.Body className="centered-modal">
        {rememberedNickname && !useNew ? (
          <>
            <p>Ты уже был тут как <strong>{rememberedNickname}</strong>.</p>
            <Button className="modal-button" variant="warning" onClick={() => onContinue(rememberedNickname)}>
              Продолжить как {rememberedNickname}
            </Button>
            <Button className="modal-button" variant="outline-warning" onClick={() => setUseNew(true)}>
              Войти под новым ником
            </Button>
          </>
        ) : (
          <>
            <input className="modal-input" type="text" ref={inputRef} />
            <Button className="modal-button" variant="warning" onClick={enter}>Войти</Button>
            {rememberedNickname && (
              <Button className="modal-button" variant="outline-warning" onClick={() => setUseNew(false)}>
                Назад
              </Button>
            )}
          </>
        )}
        <h5 className="link-text">Ссылка на комнату</h5>
        <div className="link-block">
          <div className="room-link">
            <p>{roomLink}</p>
            <button className="icon share-icon" onClick={onShare}><ShareIcon /></button>
          </div>
        </div>
      </Modal.Body>
    </Modal>
  )
}
