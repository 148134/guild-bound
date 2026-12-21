import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { active, due, media, money, save, saved, shop, shopSite } from './api'
import type { Product, Line, Settings, Fabric, Order, Proof, Customer } from './api'

const totalQty = (l: Line[]) => l.reduce((q, v) => q + v.qty, 0)
const blank: Line = {
  product_id: 0,
  mode: 'ready',
  size: '',
  color: '',
  qty: 1,
  fabric_id: '',
  description: '',
  addons: [],
}
function stocks(p: Product, c: string) {
  return p.stock_by_color[c] ?? (p.colors.length ? {} : p.stock)
}
function available(p: Product, c: string) {
  return Object.values(stocks(p, c)).some((q) => q > 0)
}
function photo(url?: string) {
  const file = media(url)
  return file ? '/api/market/' + file : undefined
}

export function useShop(customer: Customer) {
  const request = <T,>(path: string, body?: object) => shop<T>(path, body, undefined, customer.id)
  const key = 'cart:' + customer.id
  const [cart, setCart] = useState<Line[]>(() => saved(key, []))
  const [products, productsReady] = useState<Product[]>([])
  const [settings, settingsReady] = useState<Settings>()
  const [fabrics, fabricsReady] = useState<Fabric[]>([])
  const [orders, ordersReady] = useState<Order[]>([])
  const [proofs, proofsReady] = useState<Proof[]>([])
  const [error, fail] = useState('')
  const [statusError, statusFail] = useState('')
  const [syncing, setSync] = useState(false)
  const latest = useRef(0)
  const [tick, refresh] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    const get = <T,>(path: string) => shop<T>(path, undefined, c.signal)
    fail('')
    Promise.all([get<Product[]>('products'), get<Settings>('settings/public'), get<Fabric[]>('fabrics')])
      .then(([p, s, f]) => {
        if (!c.signal.aborted) {
          productsReady(p)
          settingsReady(s)
          fabricsReady(f)
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(e.message)
      })
    return () => c.abort()
  }, [tick])
  async function sync() {
    const batch = ++latest.current
    setSync(true)
    try {
      const [list, checks] = await Promise.all([
        request<Order[]>('orders/mine'),
        request<Proof[]>('payments/proofs/mine'),
      ])
      if (batch !== latest.current) return
      ordersReady(list)
      proofsReady(checks)
      statusFail('')
    } catch (e) {
      if (batch === latest.current) statusFail((e as Error).message)
    } finally {
      if (batch === latest.current) setSync(false)
    }
  }
  useEffect(() => {
    void sync()
    const check = () => {
      if (!document.hidden) void sync()
    }
    const timer = setInterval(check, 45000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      latest.current++
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  function update(next: Line[]) {
    setCart(next)
    save(key, next)
  }
  function add(line: Line) {
    if (line.mode === 'ready') {
      const p = products.find((p) => p.id === line.product_id)!
      const same = cart.filter(
        (l) => l.product_id === p.id && l.mode === 'ready' && l.color === line.color && l.size === line.size,
      )
      if (totalQty(same) + line.qty > (stocks(p, line.color)[line.size] ?? 0))
        return 'That exceeds available stock including your cart.'
    }
    update([...cart, line])
  }
  const proof = (o: Order) => proofs.find((p) => p.key === o.code)
  const waiting = (o: Order) => proofs.some((p) => p.key === o.code && p.status === 'submitted')
  const open = orders.filter((o) => active(o) && o.balance > 0)
  const pay = open.find((o) => due(o) > 0 && !waiting(o))
  const pending = open.reduce(
    (sum, o) => sum + o.items.filter((i) => i.mode !== 'addon').reduce((n, l) => n + l.qty, 0),
    0,
  )
  const count = totalQty(cart) + pending
  const cartState = count ? 2 : orders.some((o) => active(o) && o.paid > 0) ? 1 : 0
  const next = pay
    ? 'Pay ' + pay.code
    : cart.length
      ? 'Review your cart'
      : open.length
        ? 'Track order ' + open[0].code
        : 'Choose a product'
  const prices = cart.map((l) => {
    const p = products.find((p) => p.id === l.product_id)
    if (!p || !settings) return null
    if (l.mode === 'custom') {
      const fabric = fabrics.find((f) => String(f.id) === l.fabric_id)
      if (!p.custom_allowed || !fabric) return null
      return (p.custom_price + fabric.surcharge) * l.qty
    }
    if ((stocks(p, l.color)[l.size] ?? 0) < l.qty) return null
    return (
      l.qty *
      ((l.qty >= settings.min_wholesale ? p.wholesale_price : p.price) +
        p.addons.filter((a) => l.addons.includes(a.name)).reduce((n, a) => n + a.price, 0))
    )
  })
  const total = prices.reduce<number>((n, v) => n + (v ?? 0), 0)
  const [phone, remember] = useState(customer.phone)
  async function submit(contact: string) {
    const lines = cart.map((l) =>
      l.mode === 'custom'
        ? { ...l, method: 'desc' }
        : {
            product_id: l.product_id,
            mode: 'ready',
            items: [{ size: l.size, color: l.color, qty: l.qty }],
            addons: l.addons,
          },
    )
    const order = await request<Order>('orders', {
      lines,
      phone: contact,
      ship_by: 'pickup',
      fulfil_type: 'pickup',
      agree_terms: true,
      agree_privacy: true,
    })
    remember(contact)
    ordersReady((old) => [order, ...old.filter((v) => v.code !== order.code)])
    update([])
    void sync()
    return order.code
  }
  async function receipt(o: Order, file: File, ref: string) {
    if (file.size > 4000000) throw Error('Choose a JPG, PNG or WebP under 4 MB.')
    const body = new FormData()
    body.append('file', file)
    const { url } = await request<{ url: string }>('uploads/private', body)
    const result = await request<Proof>('payments/proofs', {
      kind: o.status === 'payment_due' ? 'confirm' : 'balance',
      key: o.code,
      ref,
      screenshot: url,
    })
    proofsReady((old) => [result, ...old])
    void sync()
  }
  return {
    cart,
    products,
    settings,
    fabrics,
    orders,
    statusError,
    error,
    syncing,
    sync,
    retry: () => refresh(tick + 1),
    add,
    update,
    proof,
    waiting,
    count,
    cartState,
    next,
    prices,
    total,
    submit,
    receipt,
    phone,
    ready: !!settings,
  }
}
type Store = ReturnType<typeof useShop>
function StockState({ store: s }: { store: Store }) {
  return s.error ? (
    <div role="alert">
      {s.error} <button onClick={s.retry}>Retry</button>
    </div>
  ) : !s.settings ? (
    <p>Opening the shop…</p>
  ) : null
}
export function Catalog({
  store: s,
  custom,
  added,
  editCat,
}: {
  store: Store
  custom: boolean
  added: () => void
  editCat: () => void
}) {
  const [selected, choose] = useState(-1)
  const [q, query] = useState('')
  const [line, set] = useState<Line>(blank)
  const [error, fail] = useState('')
  const p = s.products.find((p) => p.id === selected)
  const stock = p && stocks(p, line.color)
  const list = s.products.filter(
    (item) =>
      (!custom || item.custom_allowed) &&
      [item.name, item.category].join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  const update = (patch: Partial<Line>) => {
    set({ ...line, ...patch })
    fail('')
  }
  function select(item: Product) {
    const color = item.colors.find((c) => available(item, c)) ?? item.colors[0] ?? ''
    const size = Object.keys(stocks(item, color)).find((k) => stocks(item, color)[k] > 0) ?? ''
    const fabric = s.fabrics.find((f) => !item.fabric_ids.length || item.fabric_ids.includes(f.id))
    choose(item.id)
    fail('')
    set({
      ...blank,
      product_id: item.id,
      color,
      size,
      mode: custom ? 'custom' : 'ready',
      fabric_id: String(fabric?.id ?? ''),
    })
  }
  const fabric = s.fabrics.find((f) => String(f.id) === line.fabric_id)
  const price =
    p && s.settings
      ? custom
        ? p.custom_price + (fabric?.surcharge ?? 0)
        : (line.qty >= s.settings.min_wholesale ? p.wholesale_price : p.price) +
          p.addons.filter((a) => line.addons.includes(a.name)).reduce((n, a) => n + a.price, 0)
      : 0
  const max = custom ? 50 : Math.min(500, stock?.[line.size] ?? 0)
  return (
    <>
      <small className="gb-overline">LDSeven Tailoring</small>
      <h2>{custom ? 'Tailor’s workshop' : 'Clothing stall'}</h2>
      <StockState store={s} />
      {custom && !p && (
        <div className="gb-spread">
          <span>Make a custom garment</span>
          <button className="gb-link" onClick={editCat}>
            Edit your cat →
          </button>
        </div>
      )}
      {!p && s.ready && (
        <>
          <input
            type="search"
            value={q}
            aria-label="Find a garment"
            placeholder="Search products…"
            onChange={(e) => query(e.target.value)}
          />
          <div className="gb-products">
            {list.map((v) => (
              <button key={v.id} onClick={() => select(v)}>
                <ProductImage product={v} />
                <small>{v.category}</small>
                <strong>{v.name}</strong>
                <b>
                  {!custom && !(v.colors.length ? v.colors : ['']).some((c) => available(v, c))
                    ? 'Out of stock'
                    : money(custom ? v.custom_price : v.price)}
                </b>
              </button>
            ))}
          </div>
          {!list.length && <p>No garments found here.</p>}
        </>
      )}
      {p && (
        <form
          className="gb-item"
          onSubmit={(e) => {
            e.preventDefault()
            if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > max) return
            const message = s.add(line)
            if (message) fail(message)
            else added()
          }}
        >
          <button type="button" className="gb-link" onClick={() => choose(-1)}>
            ← All garments
          </button>
          <div className="gb-itemtitle">
            <ProductImage product={p} />
            <div>
              <h3>{p.name}</h3>
              <strong>{money(price)} each</strong>
              {!custom && <p>Wholesale from {s.settings?.min_wholesale} pieces per line</p>}
            </div>
          </div>
          {custom ? (
            <>
              <label>
                Fabric
                <select required value={line.fabric_id} onChange={(e) => update({ fabric_id: e.target.value })}>
                  <option value="">Choose fabric</option>
                  {s.fabrics
                    .filter((f) => !p.fabric_ids.length || p.fabric_ids.includes(f.id))
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} +{money(f.surcharge)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Size, fit and custom details
                <textarea
                  required
                  maxLength={500}
                  placeholder="Medium, short sleeves, navy trim…"
                  value={line.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </label>
              <small>The shop requires a {s.settings?.down_pct}% deposit after confirmation.</small>
            </>
          ) : (
            <>
              <div className="gb-pair">
                <label>
                  Color
                  <select
                    value={line.color}
                    onChange={(e) => {
                      const color = e.target.value
                      const by = stocks(p, color)
                      update({ color, size: Object.keys(by).find((k) => by[k] > 0) ?? '', qty: 1 })
                    }}
                  >
                    {(p.colors.length ? p.colors : ['']).map((c) => (
                      <option key={c} value={c} disabled={!available(p, c)}>
                        {c || 'Standard'}
                        {!available(p, c) ? ' · Sold out' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Size
                  <select value={line.size} onChange={(e) => update({ size: e.target.value, qty: 1 })}>
                    {Object.entries(stock ?? {}).map(([k, v]) => (
                      <option key={k} value={k} disabled={!v}>
                        {k || 'One size'} · {v} left
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {p.size_chart?.[line.size] && (
                <small>
                  {Object.entries(p.size_chart[line.size])
                    .map(([k, v]) => k + ' ' + v)
                    .join(' · ')}{' '}
                  (inches)
                </small>
              )}
              {p.addons.map((a) => (
                <label className="gb-check" key={a.name}>
                  <input
                    type="checkbox"
                    checked={line.addons.includes(a.name)}
                    onChange={(e) =>
                      update({
                        addons: e.target.checked
                          ? [...line.addons, a.name]
                          : line.addons.filter((v) => v !== a.name),
                      })
                    }
                  />
                  {a.name} +{money(a.price)}
                </label>
              ))}
            </>
          )}
          <label>
            Quantity
            <input
              type="number"
              min={1}
              max={max || 1}
              value={line.qty || ''}
              required
              onChange={(e) => update({ qty: Number(e.target.value) })}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="gb-main" disabled={!max || (custom && !line.description.trim())}>
            {max ? 'Add to cart · ' + money(price * line.qty) : 'Out of stock'}
          </button>
        </form>
      )}
    </>
  )
}
function ProductImage({ product: p }: { product: Product }) {
  const [failed, hide] = useState(false)
  const src = photo(p.images[0])
  return src && !failed ? (
    <img className="gb-product" alt="" loading="lazy" src={src} onError={() => hide(true)} />
  ) : (
    <span className="gb-product gb-fallback" aria-hidden="true">
      <svg width="65%" height="70%" viewBox="0 0 48 48" stroke="#334435" strokeWidth="1.6" strokeLinejoin="round">
        {p.garment_type === 'pants' ? (
          <g fill="#738ea9">
            <path d="M12 5h24l2 38H27l-3-23-3 23H10Z" />
            <path d="M12 10h24m-24 7 7-7m17 7-7-7M10 39h11m6 0h11" />
          </g>
        ) : p.garment_type === 'dress' ? (
          <g fill="#df836e">
            <path d="M15 5h6a3 4 0 0 0 6 0h6v8l-4 6 11 22q-16 4-32 0l11-22-4-6Z" />
            <path d="M19 19h10m-11 3h12m-12 17 3-12m9 12-3-12" />
          </g>
        ) : (
          <g fill={['#7fcaaa', '#e8b465', '#9db8cd'][p.id % 3]}>
            <path d="M16 6h4q4 6 8 0h4l13 9-7 10-5-4v20H15V21l-5 4-7-10Z" />
            <path d="m16 6 4 9 4-6 4 6 4-9m-8 3v13" fill="#fff7df" />
          </g>
        )}
      </svg>
    </span>
  )
}

export function Cashier({
  store: s,
  browse,
  lock,
}: {
  store: Store
  browse: () => void
  lock: (v: boolean) => void
}) {
  const [sending, busy] = useState(false)
  const [error, fail] = useState('')
  const [notice, say] = useState('')
  const guard = useRef(false)
  async function confirm(e: FormEvent<HTMLFormElement>, o?: Order) {
    e.preventDefault()
    if (guard.current) return
    const form = new FormData(e.currentTarget)
    guard.current = true
    lock(true)
    busy(true)
    fail('')
    say('')
    try {
      if (o) {
        await s.receipt(o, form.get('file') as File, String(form.get('ref')))
        say('Receipt sent for ' + o.code + '. The shop will check it before your cart empties.')
      } else {
        const code = await s.submit(String(form.get('phone')))
        say('Order ' + code + ' sent. Wait for the shop to confirm before paying.')
      }
    } catch (e) {
      fail((e as Error).message)
    } finally {
      guard.current = false
      lock(false)
      busy(false)
    }
  }
  const cfg = s.settings
  const qr = photo(cfg?.gcash?.qr)
  return (
    <>
      <small className="gb-overline">LDSeven Tailoring</small>
      <h2>Cart & payments</h2>
      <StockState store={s} />
      {notice && (
        <p className="gb-notice" role="status">
          {notice}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {s.cart.length > 0 && cfg ? (
        <form className="gb-item" onSubmit={(e) => confirm(e)}>
          {s.cart.map((l, i) => (
            <div key={i} className="gb-row">
              <div>
                <strong>
                  {l.qty} × {s.products.find((p) => p.id === l.product_id)?.name ?? 'Unavailable'}
                </strong>
                <small>
                  {l.mode === 'ready'
                    ? [l.color, l.size, ...l.addons].join(' · ')
                    : [s.fabrics.find((f) => String(f.id) === l.fabric_id)?.name, l.description].join(' · ')}
                </small>
              </div>
              <b>{s.prices[i] === null ? 'Unavailable' : money(s.prices[i]!)}</b>
              <button
                className="gb-link"
                type="button"
                disabled={sending}
                onClick={() => s.update(s.cart.filter((_, j) => i !== j))}
              >
                Remove
              </button>
            </div>
          ))}
          <div className="gb-spread">
            <strong>Estimated total</strong>
            <strong>{money(s.total)}</strong>
          </div>
          <p>
            Pickup at {cfg.ship?.pickup?.line || cfg.shop.address}. The shop checks prices and stock before
            requesting payment.
          </p>
          <label>
            Contact number
            <input type="tel" required name="phone" defaultValue={s.phone} placeholder="09XX XXX XXXX" />
          </label>
          {(
            [
              ['Terms of sale', cfg.terms],
              ['Privacy notice', cfg.privacy],
            ] as const
          ).map(([label, doc]) => (
            <div key={label}>
              <details>
                <summary>
                  {label} · v{doc.v}
                </summary>
                <p>{doc.text}</p>
              </details>
              <label className="gb-check">
                <input type="checkbox" required /> I accept the {label.toLowerCase()}.
              </label>
            </div>
          ))}
          {s.total < cfg.min_order && <p>Order minimum is {money(cfg.min_order)}.</p>}
          {cfg.ship?.pickup?.on === false && (
            <p>
              Pickup is closed. Visit the{' '}
              <a href={shopSite} target="_blank" rel="noreferrer">
                LDSeven shop
              </a>{' '}
              for delivery.
            </p>
          )}
          <button
            className="gb-main"
            disabled={
              sending || s.total < cfg.min_order || s.prices.includes(null) || cfg.ship?.pickup?.on === false
            }
          >
            {sending ? 'Sending…' : 'Place pickup order · ' + money(s.total)}
          </button>
        </form>
      ) : null}
      {!s.cart.length && !s.orders.some((o) => active(o) && o.balance > 0) && (
        <div className="gb-spread">
          <p>Your cart is empty.</p>
          <button className="gb-link" onClick={browse}>
            Visit shop →
          </button>
        </div>
      )}
      <div className="gb-spread">
        <h3>My orders</h3>
        <button className="gb-link" disabled={sending || s.syncing} onClick={() => void s.sync()}>
          {s.syncing ? 'Checking…' : 'Refresh'}
        </button>
      </div>
      {s.statusError && <p role="alert">{s.statusError}</p>}
      {s.orders.map((o) => {
        const amount = due(o)
        const waiting = s.waiting(o)
        const rejection = s.proof(o)
        return (
          <section className="gb-order" key={o.code}>
            <div className="gb-spread">
              <strong>{o.code}</strong>
              <b>
                {!active(o)
                  ? o.status
                  : !o.balance
                    ? 'Paid'
                    : waiting
                      ? 'Checking payment'
                      : o.status === 'submitted'
                        ? 'Awaiting shop confirmation'
                        : o.status.replace(/_/g, ' ')}
              </b>
            </div>
            {o.items.map((i, k) => (
              <small key={k}>
                {i.qty} × {i.name} · {i.detail}
              </small>
            ))}
            <span>
              Total {money(o.total)} · Paid {money(o.paid)} · Balance {money(o.balance)}
            </span>
            {o.reason && <p>{o.reason}</p>}
            {amount > 0 && !waiting && cfg && (
              <form className="gb-item" onSubmit={(e) => confirm(e, o)}>
                {rejection?.status === 'rejected' && <p role="alert">Receipt declined. {rejection.reason}</p>}
                <h3>GCash · {money(amount)} due</h3>
                {o.pay_by && <small>Pay by {o.pay_by}</small>}
                {qr && <img className="gb-qr" src={qr} alt="Shop GCash QR code" />}
                <strong>
                  {cfg.gcash.name} {cfg.gcash.number}
                </strong>
                <p>
                  {qr || cfg.gcash.number
                    ? 'Send the amount in GCash, then submit your receipt here.'
                    : 'Contact LDSeven for the payment details before sending money.'}{' '}
                  Never share a PIN or OTP.
                </p>
                <label>
                  13-digit GCash reference
                  <input name="ref" required inputMode="numeric" pattern="[0-9]{13}" maxLength={13} />
                </label>
                <label>
                  Receipt image · up to 4 MB
                  <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required />
                </label>
                <button className="gb-main" disabled={sending}>
                  {sending ? 'Sending…' : 'Submit payment proof'}
                </button>
              </form>
            )}
          </section>
        )
      })}
    </>
  )
}
