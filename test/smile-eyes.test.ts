// The smile patch's own eyes, without a GPU: their switch (stepSmileEyes) and how opaque they are drawn
// (smileEyesAlpha), against the rest of the patch (patchAlpha). The patch's closed eyes used to fade with it, over the
// open ones: any smile held between 0.3 and 0.7 showed two pairs of eyes. Puppet.update eases the smile shown toward
// params.smile at dt * 7, as here
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SMILE_EYES, patchAlpha, smileEyesAlpha, stepSmileEyes } from '../src/runtime/params'

/** a smile played at `fps` frame by frame from `from` (the switch as it is there) toward each target in turn, held
 *  `hold` s each: per frame the smile shown, the patch's alpha and its eyes' */
function play(targets: number[], { fps = 60, hold = 2, from = 0, e0 = 0, on0 = false } = {}) {
  let w = from, e = e0, on = on0
  const frames: { w: number; a: number; eyes: number }[] = []
  for (const target of targets) {
    for (let i = 0; i < Math.round(hold * fps); i++) {
      const dt = 1 / fps
      w += (target - w) * Math.min(1, dt * 7);
      [e, on] = stepSmileEyes(e, on, w, dt)
      const a = patchAlpha(w)
      frames.push({ w, a, eyes: smileEyesAlpha(e, a) })
    }
  }
  return frames
}

test('a smile held anywhere shows one pair of eyes, whichever way it came', () => {
  for (let v = 0; v <= 1.0001; v += 0.01) {
    for (const from of [0, 1]) {
      const f = play([v], { from, e0: from, on0: from === 1 })
      const { eyes } = f[f.length - 1]
      assert.ok(eyes === 0 || eyes === 1, `held ${v.toFixed(2)} from ${from}: the smile's eyes at ${eyes}`)
    }
  }
})

test('where the patch is hidden or whole its eyes are too, whatever the switch says', () => {
  for (const e of [0, 0.3, 0.5, 0.9, 1]) {
    assert.equal(smileEyesAlpha(e, 0), 0)
    assert.equal(smileEyesAlpha(e, 1), 1)
  }
  for (const w of [0, 0.1, 0.3, 0.7, 0.8, 1]) {
    for (const e of [0, 1]) {
      const a = patchAlpha(w)
      if (a === 0 || a === 1) assert.equal(smileEyesAlpha(e, a), a, `smile ${w}`)
    }
  }
})

test('the switch has a dead band: on above it, off below it, kept inside it', () => {
  assert.deepEqual(stepSmileEyes(0, false, SMILE_EYES.on, 0), [0, true])
  assert.deepEqual(stepSmileEyes(1, true, SMILE_EYES.off, 0), [1, false])
  assert.deepEqual(stepSmileEyes(0, false, 0.5, 1), [0, false])
  assert.deepEqual(stepSmileEyes(1, true, 0.5, 1), [1, true])
  // a tracked smile wavering around the middle (±0.015, as a webcam's does) never switches
  let e = 0, on = false
  for (let i = 0; i < 600; i++) [e, on] = stepSmileEyes(e, on, 0.5 + 0.015 * Math.sin(i * 0.7), 1 / 60)
  assert.deepEqual([e, on], [0, false])
  // a time step backwards (or none) moves nothing; a long one finishes the switch
  assert.deepEqual(stepSmileEyes(0.5, true, 0.9, -1), [0.5, true])
  assert.deepEqual(stepSmileEyes(0, true, 0.9, 10), [1, true])
})

test('the eyes switch in a short fade, over before the patch is whole, at 60, 30 and 24 fps', () => {
  for (const fps of [60, 30, 24]) {
    for (const [from, to] of [[0, 1], [1, 0]]) {
      const f = play([to], { fps, from, e0: from, on0: from === 1, hold: 1 })
      const between = f.filter((x) => x.eyes > 0 && x.eyes < 1)
      assert.ok(between.length * (1 / fps) <= SMILE_EYES.fade + 1 / fps, `${fps} fps ${from}->${to}: ${between.length} frames between`)
      // no frame jumps further than one of the fade's own steps (the patch's ends would pull it there at once)
      let jump = 0
      for (let i = 1; i < f.length; i++) jump = Math.max(jump, Math.abs(f[i].eyes - f[i - 1].eyes))
      assert.ok(jump <= Math.min(1, 1.5 / (fps * SMILE_EYES.fade)) + 1e-9, `${fps} fps ${from}->${to}: a step of ${jump.toFixed(3)}`)
      assert.equal(f[f.length - 1].eyes, to)
    }
  }
})
