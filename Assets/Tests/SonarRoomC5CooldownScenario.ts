// Criterion 5: a second pinch within 0.5 s of a pulse does nothing.
// Input path: REAL IK - two back-to-back pinches on the Floor Interactable via the LEAF
// IK interactor (head-ray; the hand rig's pinch animation is too slow to land inside 0.5 s),
// then a scripted requestPing cross-check.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, DEFAULT_EVENT_TIMEOUT_MS} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {getMain, getInteractable, log, expectTrue, waitCooldown} from "./SonarRoomLeafHelpers"

@component
export class SonarRoomC5CooldownScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    const floor = getInteractable("Floor")
    const ray = new DefaultLeafInteractor("C5PinchRay")
    ray.eventTimeoutMs = DEFAULT_EVENT_TIMEOUT_MS

    const p0 = main.pulseCount
    const i0 = main.ignoredPingCount
    await ray.trigger(floor)
    const t1 = getTime()
    expect(main.pulseCount).toBe(p0 + 1)
    const ringsAfterFirst = main.ringsVisible
    const gapAfterFirst = main.gapLabelText

    await ray.trigger(floor)
    const t2 = getTime()
    const dt = t2 - t1
    log(`C5 second real pinch dt=${dt.toFixed(3)}s pulses=${main.pulseCount} ignored=${main.ignoredPingCount}`)
    expectTrue(dt < 0.5, `second pinch landed inside 0.5 s (dt=${dt.toFixed(3)}); otherwise the test is inconclusive`)
    expect(main.pulseCount).toBe(p0 + 1)
    expect(main.ignoredPingCount).toBe(i0 + 1)
    expect(main.ringsVisible).toBe(ringsAfterFirst)
    expect(main.gapLabelText).toBe(gapAfterFirst)
    expect(main.pulse.pulseIndex).toBe(p0 + 1)

    // After the cooldown a pinch works again.
    await waitCooldown()
    await ray.trigger(floor)
    expect(main.pulseCount).toBe(p0 + 2)

    // Scripted cross-check: immediate second requestPing is refused.
    await waitCooldown()
    expect(main.requestPing("leaf-a")).toBe(true)
    expect(main.requestPing("leaf-b")).toBe(false)
    expect(main.pulseCount).toBe(p0 + 3)
    expect(main.ignoredPingCount).toBe(i0 + 2)
    await sleep(100)
    log("C5 PATH real head-ray IK pinch x2 (+ scripted requestPing cross-check)")
    log("C5 PASS")
  }
}
