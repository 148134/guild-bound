import assert from 'node:assert/strict'
import test from 'node:test'
import {
  gardenFloor,
  marketFloor,
  distance,
  moveOnFloor,
  onFloor,
  places,
  projection,
  route,
} from '../src/market/playfield.ts'

const garden = gardenFloor({ width: 516, top: 64 }, { width: 1280, top: 64, bottom: 486 }, { width: 422 }, 640)

function canWalk(start, end, floor) {
  let p = start
  for (let i = 0; i < 800 && distance(p, end) > 2; i++) {
    const to = route(p, end, floor)
    const scale = Math.min(1, 8 / distance(p, to))
    p = moveOnFloor(p, (to.x - p.x) * scale, (to.y - p.y) * scale, floor)
    assert.deepEqual(p, onFloor(p, floor))
  }
  assert.ok(distance(p, end) <= 2, JSON.stringify({ start, end, p }))
}

test('visitors can cross both sides of the void and return to the gate around the title', () => {
  const left = { x: garden.left, y: garden.bottom }
  const right = { x: garden.right, y: garden.bottom }
  assert.ok(left.x < 0 && right.x > 760)
  canWalk(left, right, garden)
  canWalk(right, places.gate, garden)
  canWalk(places.gate, left, garden)
  assert.equal(onFloor({ x: 380, y: garden.bottom }, garden).y, garden.edge)
})

test('every stall connects to both Campus Commons exits with and without a cart', () => {
  for (const cart of [0, 1, 2]) {
    const floor = marketFloor(cart)
    for (const stall of [places.shop, places.tailor, places.cashier]) {
      for (const exit of [places.south, places.portal]) {
        canWalk(stall, exit, floor)
        canWalk(exit, stall, floor)
      }
    }
    assert.equal(moveOnFloor({ x: 420, y: floor.edge }, 0, 12, floor).y, floor.edge)
  }
})

test('presence preserves all four corners over the existing socket coordinates', () => {
  for (const home of [true, false]) {
    const floor = home ? garden : marketFloor(0)
    const wire = projection(home, floor)
    for (const x of [floor.left, floor.right]) {
      for (const y of [floor.top, floor.bottom]) {
        const p = onFloor({ x, y }, floor)
        const sent = wire.send(p)
        assert.ok(sent.x >= 0 && sent.x <= (home ? 760 : 1000))
        assert.ok(sent.y >= 0 && sent.y <= (home ? 620 : 563))
        assert.ok(distance(wire.receive(sent), p) < 1e-6)
      }
    }
  }
})
