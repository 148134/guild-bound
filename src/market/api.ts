import type { Profile } from '../components/NameGate'

export type Customer = { id: number; name: string; email: string; phone: string }
export type Look = Profile & { gender: string; hair: number; accessory: number }
export type Product = {
  id: number
  name: string
  category: string
  price: number
  wholesale_price: number
  images: string[]
  colors: string[]
  stock_by_color: Record<string, Record<string, number>>
  stock: Record<string, number>
  garment_type: string
  custom_allowed: boolean
  custom_price: number
  fabric_ids: number[]
  addons: { name: string; price: number }[]
  size_chart: Record<string, Record<string, string>>
}
export type Fabric = { id: number; name: string; surcharge: number }
export type Settings = {
  terms: { v: string; text: string }
  privacy: { v: string; text: string }
  min_order: number
  min_wholesale: number
  down_pct: number
  gcash: { qr: string; name: string; number: string }
  shop: { address: string }
  ship: { pickup: { on: boolean; line: string } }
}
export type Line = {
  product_id: number
  mode: 'ready' | 'custom'
  size: string
  color: string
  qty: number
  fabric_id: string
  description: string
  addons: string[]
}
export type Order = {
  code: string
  status: string
  total: number
  paid: number
  balance: number
  due_now: number
  pay_by: string
  reason: string
  items: { name: string; qty: number; mode: string; detail: string }[]
}
export type Proof = { key: string; status: string; reason: string }
export const shopSite = 'https://bbs-primo-it14.onrender.com'
export const money = (x: number) => '₱' + x.toLocaleString('en-PH')
export const media = (url?: string) => url?.match(/\/api\/((?:files|uploads)\/[a-z0-9_.-]+)$/i)?.[1]
export const due = (o: Order) =>
  o.status === 'payment_due'
    ? o.due_now
    : ['placed', 'production', 'ready', 'released'].includes(o.status)
      ? o.balance
      : 0
export const active = (o: Order) => !['cancelled', 'declined', 'expired', 'refunded'].includes(o.status)
export function saved<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('gb:market:' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, v: unknown) {
  try {
    localStorage.setItem('gb:market:' + key, JSON.stringify(v))
  } catch {
    /* Private browsing */
  }
}

export async function shop<T>(path: string, body?: object, signal?: AbortSignal, customerId?: number): Promise<T> {
  const upload = body instanceof FormData
  const ctl = new AbortController()
  const abort = () => ctl.abort()
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(abort, 55000)
  try {
    const res = await fetch('/api/market/' + path, {
      method: body ? 'POST' : 'GET',
      signal: ctl.signal,
      cache: 'no-store',
      headers: {
        'X-Guild': 'market',
        ...(customerId ? { 'X-Guild-Customer': String(customerId) } : {}),
        ...(body && !upload ? { 'Content-Type': 'application/json' } : {}),
      },
      body: upload ? body : body ? JSON.stringify(body) : undefined,
    })
    if (res.status === 401 && !path.startsWith('auth/')) window.dispatchEvent(new Event('guild-expired'))
    const data = await res.json().catch(() => null)
    if (!res.ok || !data) throw Error(data?.detail || 'Could not reach LDSeven. Please try again.')
    return data
  } catch (e) {
    if (ctl.signal.aborted || e instanceof TypeError)
      throw Error('No response from the shop. Check your orders before retrying.')
    throw e
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
