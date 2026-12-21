import test from 'node:test'
import assert from 'node:assert/strict'
import { rigs } from '../src/game/guardianRigs.ts'
import { advance, guardianClock, poseAt, transformJoint, windupMs } from '../src/game/guardianMotion.ts'

const idle = { art: 0, phase: 1, stage: 'idle', attack: 'sweep', warningMs: 1800, x: 210, y: 310 }

test('every guardian has unique, moving joints and a stable rest pose between steps', () => {
  assert.equal(rigs.length, 9)
  for (const [art, rig] of rigs.entries()) {
    const bones = [...rig.rear, ...rig.front]
    assert.equal(new Set(bones.map((j) => j.bone)).size, bones.length)
    const boss = { ...idle, art }
    const c = guardianClock(boss, 0)
    const initial = poseAt(c, boss, rig, 0)
    const next = { ...boss, x: 220 }
    advance(c, next, 100)
    advance(c, next, 180)
    const pose = poseAt(c, next, rig, 180)
    assert.equal(c.lastStep, 100)
    assert.equal(pose.walk, 1)
    assert.equal(poseAt(c, next, rig, 400).walk, 0)
    for (const joint of bones) {
      const transform = transformJoint(rig, joint, pose)
      assert.doesNotMatch(transform, /NaN|Infinity/)
      assert.notEqual(transform, transformJoint(rig, joint, initial), rig.kind + ' ' + joint.bone)
    }
  }
})

test('attacks only release on a server cast, once per transition', () => {
  for (const attack of ['orbs', 'sweep']) {
    const boss = { ...idle, stage: 'warning', attack, phase: 2, art: 8, warningMs: 600 }
    const c = guardianClock(boss, 0)
    assert.equal(windupMs(boss), 600)
    const key = attack === 'orbs' ? 'release' : 'punch'
    const pose = (time) => poseAt(c, boss, rigs[8], time)
    assert.equal(pose(720)[key], 0)
    boss.stage = 'recover'
    advance(c, boss, 750)
    advance(c, boss, 835)
    assert.equal(pose(870)[key], 1)
    assert.equal(pose(1400)[key], 0)
    const late = guardianClock(boss, 1400)
    assert.equal(poseAt(late, boss, rigs[8], 1400)[key], 0)
  }
})

test('exhaustion, blast, hit and defeat have separate timing', () => {
  const boss = { ...idle, stage: 'exhausted', warningMs: 3000 }
  const c = guardianClock(boss, 0)
  const pose = (time) => poseAt(c, boss, rigs[0], time)
  assert.equal(pose(1500).tired, 1)
  assert.equal(pose(2900).release, 0)
  boss.stage = 'idle'
  advance(c, boss, 3000)
  assert.equal(pose(3100).release, 1)
  advance(c, boss, 3700, 12)
  advance(c, boss, 3790, 12)
  assert.ok(pose(3790).recoil > 0.98)
  assert.ok(pose(3950).recoil < 0.001)
  boss.stage = 'cleared'
  advance(c, boss, 4000)
  assert.equal(pose(4420).dying, 1)
})

test('Earth Strike holds all guardians down until the server wakes them without a blast', () => {
  for (const [art, rig] of rigs.entries()) {
    const boss = { ...idle, art, stage: 'warning' }
    const clock = guardianClock(boss, 0)
    const pose = (t) => poseAt(clock, boss, rig, t)
    boss.stage = 'knocked'
    boss.warningMs = 3000
    advance(clock, boss, 100)
    assert.equal(pose(350).fall, 1)
    boss.warningMs = 10
    advance(clock, boss, 3090)
    assert.equal(pose(3099).fall, 1)
    boss.stage = 'idle'
    advance(clock, boss, 3100)
    assert.equal(pose(3210).release, 0)
    assert.equal(pose(3340).fall, 0)
  }
})
