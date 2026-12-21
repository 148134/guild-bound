import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CatIcon } from '../components/SkinShape'
import { KITS } from '../game/arena'
import { SKINS } from '../game/skins'
import { Atelier } from './Atelier'
import { World } from './World'
import type { Place } from './playfield'
import { guestLook, save } from './guest'
import type { Look } from './guest'
import type { Soundtrack } from '../game/sound'
import type { Profile } from '../components/NameGate'
import './market.css'

function Modal({
  children,
  close,
  wide,
  title,
}: {
  children: ReactNode
  close: () => void
  wide?: boolean
  title: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={'gb-dialog' + (wide ? ' wide' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="gb-paper">
        <button aria-label="Close" className="gb-close" onClick={close}>
          ×
        </button>
        {children}
      </div>
    </dialog>
  )
}
type Campus = (look: Look, save: (p: Profile) => void, back: () => void) => ReactNode
type Props = { audio: Soundtrack; campus: Campus }
export function Market({ audio, campus }: Props) {
  const [look, setLook] = useState(guestLook)
  const [world, travel] = useState<'garden' | 'market' | 'campus'>('garden')
  const [returning, setReturning] = useState(false)
  const [panel, show] = useState<'help' | 'wardrobe' | 'classes' | 'raids' | null>(null)

  function equip(next: Profile) {
    const updated = { ...look, ...next }
    save('look', updated)
    setLook(updated)
    show(null)
  }

  function open(place: Place | 'help') {
    if (place === 'gate') {
      save('look', look)
      travel('market')
    } else if (place === 'portal' || place === 'south') travel('campus')
    else show(place)
  }

  function back() {
    setReturning(true)
    travel('market')
  }

  return (
    <div className="guild-game">
      {world === 'campus' ? (
        campus(look, equip, back)
      ) : (
        <World
          key={world}
          look={look}
          garden={world === 'garden'}
          blocked={!!panel}
          open={open}
          audio={audio}
          returning={returning}
        />
      )}
      {panel && (
        <Modal
          title={
            { help: 'Garden gate', wardrobe: 'Cat wardrobe', classes: 'Class guide', raids: 'Raid board' }[panel]
          }
          wide={panel === 'wardrobe' || panel === 'classes'}
          close={() => show(null)}
        >
          {panel === 'wardrobe' && <Atelier value={look} done={equip} />}
          {panel === 'help' && (
            <>
              <h2>Garden gate</h2>
              <p>Tap the magical door or walk to its steps to enter Guild Market.</p>
              <p>Move with WASD, the arrow keys, the joystick or a tap on the ground. Use E to interact.</p>
              <p>
                The garden is peaceful. In Guild Market, visit the wardrobe to name and equip your cat. Your look
                stays on this browser.
              </p>
              <button className="gb-main" onClick={() => show(null)}>
                Back to the garden
              </button>
            </>
          )}
          {panel === 'classes' && (
            <>
              <h2>Class guide</h2>
              <div className="guild-roster">
                {KITS.map((kit, i) => (
                  <div key={i}>
                    <CatIcon skin={i} />
                    <div>
                      <strong>
                        {SKINS[i].label} · {kit.role}
                      </strong>
                      <small>
                        {kit.ultimate.name} · {kit.ultimate.cd}s
                      </small>
                    </div>
                  </div>
                ))}
              </div>
              <button className="gb-main" onClick={() => show('wardrobe')}>
                Choose your cat
              </button>
            </>
          )}
          {panel === 'raids' && (
            <>
              <h2>Raid board</h2>
              <p>Select Boss raid to join the fight here. Defeat every monster to reach the next wave.</p>
              <ul className="guild-waves">
                <li>
                  Wave 5 <strong>Forge Golem</strong>
                </li>
                <li>
                  Wave 10 <strong>Brass Baron</strong>
                </li>
                <li>
                  Wave 15 <strong>Gilded Phoenix</strong>
                </li>
              </ul>
              <p>
                You have one life per raid. If you fall, you can watch your team or leave until the fight ends.
              </p>
              <button className="gb-main" onClick={() => show(null)}>
                Back to Guild Market
              </button>
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
