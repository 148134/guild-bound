import test from 'node:test'
import assert from 'node:assert/strict'
import { clashFrame, clashMotion, COUNTER_MS, RETURN_MS, RUSH_MS, DUEL_CYCLE, BOSS_CYCLE } from '../src/game/clashMotion.ts'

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


test('duelists cross on separate lanes and meet again from opposite sides', () => {
  for (const side of [-1,1]) {
    const at = ms => clashFrame(ms, true, side, 1)
    const cross = at(258)
    const turn = at(RETURN_MS)
    const chase = at(1200)
    const counter = at(COUNTER_MS)
    assert.ok(Math.abs(cross.left.x-cross.right.x) < 1)
    assert.ok(Math.abs(cross.left.y-cross.right.y) > 70)
    assert.equal(cross.motion.contact, 0)
    assert.ok((cross.left.scale-1)*(cross.right.scale-1) < 0)
    assert.ok(turn.right.x < turn.left.x)
    assert.ok(chase.left.y*cross.left.y < 0 && chase.right.y*cross.right.y < 0)
    assert.equal(chase.motion.contact, 0)
    assert.ok(counter.right.x > counter.left.x)
    assert.ok(Math.abs(counter.motion.contactX-turn.motion.contactX) > 40)
    for (const { left, right, motion: m } of [turn, counter]) {
      assert.equal(m.contact, 1)
      assert.equal(m.contactX, (left.x+right.x)/2)
      assert.equal(m.cue, 2)
      assert.ok(m.zoom > 1.15 && m.burst === 0)
    }
  }
})

test('a breakthrough closes from the previous positions without changing player identity', () => {
  for (const t of [185, 490, 620, 940, 1200, 1790]) {
    const from = clashFrame(t, true, 1, 1)
    const begin = clashFrame(0, true, -1, 2, from)
    const hit = clashFrame(90, true, -1, 2, from)
    assert.equal(begin.motion.contact, 0)
    for (const key of ['left', 'right']) {
      assert.ok(Math.abs(begin[key].x-from[key].x) < 1e-6)
      assert.equal(begin[key].y, from[key].y)
      assert.equal(begin[key].height, from[key].height)
    }
    assert.equal(hit.motion.contact, 1)
    assert.equal(hit.left.x > hit.right.x, from.left.x > from.right.x)
    const launch = clashFrame(290, true, -1, 2, from)
    assert.ok(launch.left.height > 30 && launch.right.height < 3)
  }
})

test('guardian flanks line up with the boss and the cat returns before timeout', () => {
  for (const sign of [-1,1]) {
    const cat = t => {
      const f = clashFrame(t, false, sign, 1)
      return sign < 0 ? f.left : f.right
    }
    assert.ok(cat(258).y < -25 && cat(1030).y > 48)
    assert.equal(cat(0).x, sign*67)
    assert.equal(cat(RETURN_MS).x, -sign*67)
    assert.equal(cat(1350).x, sign*67)
    assert.equal(cat(2599).x, cat(0).x)
    assert.equal(clashMotion(RETURN_MS, false, sign, 1).contactX, -sign*34)
  }
})

test('all variants stay in frame, move continuously and keep the cats apart', () => {
  for (const duel of [false,true]) for (const sign of [-1,1]) {
    let prev
    for (let t = 0; t < (duel ? DUEL_CYCLE*6 : 2600); t += 4) {
      const f = clashFrame(t, duel, sign, 1)
      const { motion: m, left: a, right: b } = f
      assert.ok(Object.values(m).every(x => typeof x === 'boolean' || Number.isFinite(x)))
      assert.ok(m.distance >= 0 && m.distance <= 119 && m.zoom >= 1 && m.zoom <= 1.3)
      if (duel) assert.ok(Math.hypot(a.x-b.x, a.y-a.height-b.y+b.height) >= 65)
      for (const key of ['left','right']) {
        const p = f[key]
        assert.ok(Math.abs(p.x) < 180 && Math.abs(p.y-p.height) < 75)
        assert.ok(p.scale >= .83 && p.scale <= 1.17)
        if (prev) assert.ok(Math.hypot(p.x-prev[key].x,p.y-prev[key].y) < 11)
      }
      prev = f
    }
  }
})
