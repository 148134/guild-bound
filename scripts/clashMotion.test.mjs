import test from 'node:test'
import assert from 'node:assert/strict'
import { clashMotion, RETURN_MS, RUSH_MS, DUEL_CYCLE, BOSS_CYCLE } from '../src/game/clashMotion.ts'

test('the blast sends the target into the air and the shadow stays on the floor', () => {
  for (const side of [-1, 1]) {
    const launch = clashMotion(0, true, side, 1)
    const apex = clashMotion(194, true, side, 1)
    const skid = clashMotion(365, true, side, 1)
    assert.equal(launch.distance, 0)
    assert.equal(launch.contact, 1)
    assert.equal(apex.side, side)
    assert.equal(apex.contact, 0)
    assert.ok(apex.height > 30 && apex.distance > 65)
    assert.equal(skid.height, 0)
    assert.ok(skid.distance > apex.distance && skid.landing > .9)
  }
})

test('the zoom and shock wave peak on reconnection, then settle', () => {
  const sample = ms => clashMotion(ms, true, -1, 2)
  assert.ok(sample(RUSH_MS).distance > sample(485).distance)
  assert.ok(sample(485).trail > .9)
  const hit = sample(RETURN_MS)
  assert.equal(hit.distance, 0)
  assert.equal(hit.height, 0)
  assert.equal(hit.contact, 1)
  assert.ok(hit.zoom > 1.25 && Math.abs(hit.kickX) > 5)
  assert.equal(hit.ring, 0)
  assert.ok(sample(RETURN_MS+110).ring > .5)
  assert.equal(sample(1200).zoom, 1)
  assert.equal(Math.abs(sample(1200).kickX), 0)
})

test('duels trade launches while the guardian throws the same cat twice in 2.6 seconds', () => {
  assert.equal(clashMotion(DUEL_CYCLE+200, true, -1, 1).side, 1)
  assert.equal(clashMotion(2*DUEL_CYCLE+200, true, -1, 1).side, -1)
  assert.equal(clashMotion(BOSS_CYCLE+200, false, -1, 1).side, -1)
  assert.ok(BOSS_CYCLE + RETURN_MS < 2600)
  assert.equal(clashMotion(2599, false, -1, 1).zoom, 1)
})

test('each flight path is bounded and has a stable rest pose regardless of frame rate', () => {
  for (const duel of [false, true]) {
    for (let t = 0; t < 7500; t += 7) {
      const m = clashMotion(t, duel, 1, 1)
      assert.ok(Object.values(m).every(Number.isFinite))
      assert.ok(m.distance >= 0 && m.distance <= 119)
      assert.ok(m.zoom >= 1 && m.zoom <= 1.3)
      if (m.t > 1060) assert.deepEqual([m.distance, m.height, m.contact, m.zoom], [0,0,1,1])
    }
  }
})
