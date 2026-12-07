// Criterion 4: after moving the chair back, pinching empty floor again re-measures the gap:
// teal "90 cm, clear" (or amber with the new width if under 80 cm).
// Input path: pings are REAL IK (right-hand pinch on Floor). Phase A moves the chair with a
// real head-ray drag; phases B/C place it exactly with the scripted moveArmchairTo.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, DEFAULT_EVENT_TIMEOUT_MS} from "Leaf.lspkg/Utils/common/Utils"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {
  getMain, getInteractable, log, fmt3, fmt4, rgbClose, TEAL, AMBER, expectTrue, textOf, waitCooldown,
  materialColorOf, expectedGapForArmchairX,
} from "./SonarRoomLeafHelpers"

@component
export class SonarRoomC4RemeasureScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    const floor = getInteractable("Floor")
    const chair = getInteractable("Armchair")
    const hand = LeafHandInteractor.get("right")

    const ping = async (label: string) => {
      const before = main.pulseCount
      await hand.trigger(floor)
      await sleep(100)
      expectTrue(main.pulseCount === before + 1, `${label}: real pinch on Floor fired a pulse (${before} -> ${main.pulseCount})`)
    }
    const checkGap = (label: string, exp: {cm: number; state: string; text: string}) => {
      const sc = materialColorOf("GapStripVisual")
      const lc = textOf("GapLabel").textFill.color
      log(`${label}: gapCm=${main.gapCm} state=${main.gapState} text="${main.gapLabelText}" dimmed=${main.gapLabelDimmed} strip=${fmt4(sc)} label=${fmt4(lc)}`)
      expect(main.gapCm).toBe(exp.cm)
      expect(main.gapState).toBe(exp.state)
      expect(main.gapLabelText).toBe(exp.text)
      expect(main.gapLabelDimmed).toBe(false)
      const col = exp.state === "clear" ? TEAL : AMBER
      expectTrue(rgbClose(sc, col), `${label}: gap strip ${exp.state === "clear" ? "teal" : "amber"}, got ${fmt4(sc)}`)
      expectTrue(rgbClose(lc, col), `${label}: gap label ${exp.state === "clear" ? "teal" : "amber"}, got ${fmt4(lc)}`)
      expectTrue(findSceneObjectByName("GapStripVisual").isEnabledInHierarchy, `${label}: gap strip visible`)
      const cc = main.gapCurtainColor
      expectTrue(main.gapCurtainVisible === true, `${label}: gap curtain visible`)
      expectTrue(!!cc && rgbClose(cc, col), `${label}: gap curtain ${exp.state === "clear" ? "teal" : "amber"}, got ${cc ? fmt4(cc) : "null"}`)
    }

    // First pulse: 60 cm tight.
    await ping("first")
    checkGap("C4 first", {cm: 60, state: "tight", text: "60 cm, too tight"})
    await waitCooldown()

    // Phase A: real drag the chair back (away from the table), then real re-ping.
    const ray = new DefaultLeafInteractor("C4DragRay")
    ray.eventTimeoutMs = DEFAULT_EVENT_TIMEOUT_MS
    await ray.drag(chair, new vec3(-1, 0, 0), 500)
    await sleep(150)
    const pA = main.getArmchairPosition()
    expect(main.gapLabelText).toBe("Ping to re-check")
    await waitCooldown()
    await ping("A")
    checkGap(`C4 A (real drag, chair x=${pA.x.toFixed(1)})`, expectedGapForArmchairX(pA.x))
    await waitCooldown()

    // Phase B: chair back to x=-102.5 exactly -> 90 cm clear, teal.
    const pB = main.moveArmchairTo(-102.5, -250)
    log("C4 B chair=" + fmt3(pB))
    expect(main.gapLabelText).toBe("Ping to re-check")
    await waitCooldown()
    await ping("B")
    checkGap("C4 B", {cm: 90, state: "clear", text: "90 cm, clear"})
    await waitCooldown()

    // Phase C: chair at x=-82.5 -> 70 cm, still under 80 -> amber with new width.
    const pC = main.moveArmchairTo(-82.5, -250)
    log("C4 C chair=" + fmt3(pC))
    await waitCooldown()
    await ping("C")
    checkGap("C4 C", {cm: 70, state: "tight", text: "70 cm, too tight"})
    log("C4 PATH pings=real-IK hand pinch; move A=head-ray drag, B/C=scripted moveArmchairTo")
    log("C4 PASS")
  }
}
