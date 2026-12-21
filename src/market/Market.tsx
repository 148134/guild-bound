import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Account } from './Account'
import { Atelier } from './Atelier'
import { World } from './World'
import type { Place } from './playfield'
import { Catalog, Cashier, useShop } from './Commerce'
import { saved, save, shop, shopSite } from './api'
import type { Look, Customer } from './api'
import type { Soundtrack } from '../game/sound'
import { loadProfile } from '../components/NameGate'
import type { Profile } from '../components/NameGate'
import './market.css'

function Modal({
  children,
  close,
  wide,
  title,
}: {
  children: ReactNode
  close?: () => void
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
        close?.()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close?.()
      }}
    >
      <div className="gb-paper">
        {close && (
          <button aria-label="Close" className="gb-close" onClick={close}>
            ×
          </button>
        )}
        {children}
      </div>
    </dialog>
  )
}
type Campus = (look: Look, save: (p: Profile) => void, back: () => void) => ReactNode
type Props = { audio: Soundtrack; campus: Campus }
export function Market({ audio, campus }: Props) {
  const [customer, enter] = useState<Customer>()
  const [page, show] = useState<'help' | 'gate' | null>(null)
  const [checking, check] = useState(true)
  const [message, say] = useState('')
  const restored = useRef(false)
  useEffect(() => {
    const c = new AbortController()
    function expire() {
      enter(undefined)
      say('Your shop session ended. Sign in again.')
      show('gate')
    }
    window.addEventListener('guild-expired', expire)
    if (saved('returning', false))
      shop<Customer>('auth/me', undefined, c.signal)
        .then((u) => {
          if (!c.signal.aborted && !restored.current) enter(u)
        })
        .catch(() => {})
        .finally(() => {
          if (!c.signal.aborted) check(false)
        })
    else check(false)
    return () => {
      c.abort()
      window.removeEventListener('guild-expired', expire)
    }
  }, [])
  async function logout() {
    await shop('logout', {})
    save('returning', false)
    enter(undefined)
    show(null)
    say('')
    audio.setScene(false, false)
  }
  return (
    <div className="guild-shop">
      {customer ? (
        <Town key={customer.id} audio={audio} campus={campus} customer={customer} logout={logout} />
      ) : (
        <>
          <World
            loading={checking}
            account={0}
            look={null}
            blocked={!!page}
            open={(s) => show(s === 'help' ? 'help' : 'gate')}
            cart={0}
            count={0}
            waypoint="gate"
            hint=""
            audio={audio}
          />
          {page && (
            <Modal
              title={page === 'gate' ? 'LDSeven account' : 'How to play'}
              close={() => {
                show(null)
                say('')
              }}
            >
              {page === 'gate' ? (
                <>
                  {message && <p role="status">{message}</p>}
                  <Account
                    onSignIn={(user) => {
                      restored.current = true
                      save('returning', true)
                      enter(user)
                      show(null)
                      say('')
                    }}
                  />
                </>
              ) : (
                <>
                  <h2>Garden gate</h2>
                  <p>
                    Tap anywhere to roam, including the white space. Use the arrow keys, WASD or joystick to move.
                    Tap the door or walk to its steps to enter.
                  </p>
                  <p>
                    Sign in with your LDSeven account or register with your email. Dress your cat and visit the
                    stalls. Take the glowing portal or the south path to Campus Commons.
                  </p>
                  <p>Choose Boss raid to fight 15 waves with one life. Guardians appear on waves 5, 10 and 15.
                    Choose Duel to match with another player in this lobby. Leave combat to shop or travel.</p>
                  <button className="gb-main" onClick={() => show(null)}>
                    Back to the garden
                  </button>
                </>
              )}
            </Modal>
          )}
        </>
      )}
    </div>
  )
}

function Town({ audio, customer, logout, campus }: Props & { customer: Customer; logout: () => Promise<void> }) {
  const id = customer.id
  const key = 'cat:' + id
  const [look, style] = useState<Look | null>(() => saved(key, null))
  const [playing, play] = useState(false)
  const [returning, setReturning] = useState(false)
  const [panel, show] = useState<Place | 'profile' | 'cat' | 'added' | null>(look ? null : 'cat')
  const [locked, lock] = useState(false)
  const [message, say] = useState('')
  const store = useShop(customer)
  const [old] = useState(() => (saved('legacyOwner', id) === id ? loadProfile() : null))
  const first: Look = {
    skin: 0,
    name: '',
    outfit: 1,
    saveSkin: 0,
    ...old,
    hair: 0,
    accessory: 0,
    gender: 'Unspecified',
  }
  function equip(next: Look) {
    if (!saved('legacyOwner', 0)) save('legacyOwner', id)
    if (!look && !old) next = { ...next, saveSkin: next.skin }
    save(key, next)
    style(next)
    show(null)
  }
  function back() {
    setReturning(true)
    play(false)
    audio.setScene(false, false)
    void store.sync()
  }
  if (playing && look) return campus(look, (p) => equip({ ...look, ...p }), back)
  const destination = store.next === 'Choose a product' ? 'shop' : 'cashier'
  const close = () => {
    show(null)
    say('')
  }
  const out = async () => {
    lock(true)
    try {
      await logout()
    } catch (e) {
      say((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <World
        account={id}
        look={look ?? first}
        audio={audio}
        blocked={!!panel}
        returning={returning}
        open={(s) => {
          if (look && (s === 'portal' || s === 'south')) play(true)
          else show(s === 'help' ? 'profile' : s)
        }}
        cart={store.cartState}
        count={store.count}
        waypoint={destination}
        hint={store.next}
      />
      {panel && (
        <Modal
          key={panel}
          title={panel}
          close={!look || locked ? undefined : close}
          wide={panel === 'cat' || panel === 'shop' || panel === 'tailor'}
        >
          {panel === 'cat' && (
            <>
              <Atelier value={look ?? first} done={equip} />
              {!look && (
                <button className="gb-link" disabled={locked} onClick={out}>
                  Sign out
                </button>
              )}
            </>
          )}
          {panel === 'profile' && (
            <>
              <small className="gb-overline">Guild Bound</small>
              <h2>{look?.name}</h2>
              <p>Signed in to LDSeven as {customer.email}</p>
              <button className="gb-main" onClick={() => show('cat')}>
                Customize cat
              </button>
              <button
                className="gb-outline"
                onClick={() => {
                  close()
                  play(true)
                }}
              >
                Explore campus & boss raids →
              </button>
              <p>
                Tap a stall to walk there or catch a monster for market XP. The blue portal and south path lead to
                Campus Commons. Use the Guild Market exit or the travel menu to come back.
              </p>
              <a href={shopSite} target="_blank" rel="noreferrer">
                Visit LDSeven Tailoring ↗
              </a>
              <button className="gb-link" disabled={locked} onClick={out}>
                Sign out
              </button>
            </>
          )}
          {message && <p role="alert">{message}</p>}
          {(panel === 'shop' || panel === 'tailor') && (
            <Catalog
              store={store}
              custom={panel === 'tailor'}
              added={() => {
                audio.bell(730)
                show('added')
              }}
              editCat={() => show('cat')}
            />
          )}
          {panel === 'added' && (
            <>
              <small className="gb-overline">In your cart</small>
              <h2>Ready to roll!</h2>
              <p>
                Your cat is pushing the cart. Walk to the yellow counter to review your pickup order, or keep
                shopping.
              </p>
              <button className="gb-main" onClick={close}>
                Back to the market
              </button>
              <button className="gb-link" onClick={() => show('cashier')}>
                Review cart now →
              </button>
            </>
          )}
          {panel === 'cashier' && <Cashier store={store} browse={() => show('shop')} lock={lock} />}
        </Modal>
      )}
    </>
  )
}
