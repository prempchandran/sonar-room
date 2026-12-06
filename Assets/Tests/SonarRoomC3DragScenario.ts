// Criterion 3: hovering the armchair shows the white outline and "Drag to move";
// pinch-dragging it slides it along the floor without firing a pulse, the gap label
// dims to "Ping to re-check", and the chair can't pass through walls or furniture.
// Input path: REAL IK - hover with the simulated right hand; drags with a LEAF IK
// interactor whose ray starts at the head (far-field ray drag, as on device).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil, DEFAULT_EVENT_TIMEOUT_MS} from "Leaf.lspkg/Utils/common/Utils"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {
  getMain, getInteractable, log, fmt3, fmt4, rgbClose, expectTrue, expectClose, textOf, textVisible, waitCooldown,
  materialColorOf,
} from "./SonarRoomLeafHelpers"

const WHITE = new vec3(0.949, 0.965, 0.973)

@component
export class SonarRoomC3DragScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    const floor = getInteractable("Floor")
    const chair = getInteractable("Armchair")
    const chairObj = findSceneObjectByName("Armchair")
    const hand = LeafHandInteractor.get("right")

    // First ping so a gap label exists to go stale.
    await hand.trigger(floor)
    expect(main.pulseCount).toBe(1)
    expect(main.gapLabelText).toBe("60 cm, too tight")
    await waitCooldown()

    // ---- Hover: white outline + "Drag to move"
    const outline = findSceneObjectByName("HoverOutline")
    expectTrue(!!outline && !outline.enabled, "HoverOutline hidden before hover")
    const dragHint = textOf("DragHint")
    let hoverPath = "real-IK right-hand hover"
    let hovered = false
    let outlineOn = false
    let hintOk = false
    let outlineColor = "?"
    const probe = async () => {
      await waitUntil(() => main.hoverActive, 3000, () => "hoverActive never became true")
      hovered = main.hoverActive
      outlineOn = outline.enabled
      hintOk = textVisible(dragHint) && dragHint.text === "Drag to move"
      outlineColor = fmt4(materialColorOf("HoverOutline"))
    }
    try {
      await Promise.all([hand.hover(chair, 800), probe()])
    } catch (e) {
      log("C3 hand hover failed (" + e + "); falling back to head-ray IK interactor hover")
      hoverPath = "LEAF head-ray IK interactor hover (hand hover failed)"
      const ray = new DefaultLeafInteractor("C3HoverRay")
      ray.eventTimeoutMs = DEFAULT_EVENT_TIMEOUT_MS
      await Promise.all([ray.hover(chair, 800), probe()])
    }
    log(`C3 HOVER PATH ${hoverPath}: hoverActive=${hovered} outline=${outlineOn} outlineColor=${outlineColor} hint="${dragHint.text}" visible=${textVisible(dragHint)}`)
    expect(hovered).toBe(true)
    expect(outlineOn).toBe(true)
    expectTrue(rgbClose(materialColorOf("HoverOutline"), WHITE, 0.05), "hover outline is white, got " + outlineColor)
    expect(hintOk).toBe(true)
    await sleep(200)
    expect(main.pulseCount).toBe(1) // hovering never pings

    // ---- Real drag along the floor (toward the left wall, small)
    const ray = new DefaultLeafInteractor("C3DragRay")
    ray.eventTimeoutMs = DEFAULT_EVENT_TIMEOUT_MS
    const p0 = main.getArmchairPosition()
    const w0 = chairObj.getTransform().getWorldPosition()
    const r0 = chairObj.getTransform().getWorldRotation()
    const pulses0 = main.pulseCount
    let sawDragging = false
    await Promise.all([
      ray.drag(chair, new vec3(-1, 0, 0), 600),
      waitUntil(() => main.isDragging, 3000, () => "isDragging never true").then(() => { sawDragging = true }),
    ])
    await sleep(150)
    const p1 = main.getArmchairPosition()
    const w1 = chairObj.getTransform().getWorldPosition()
    const r1 = chairObj.getTransform().getWorldRotation()
    log(`C3 DRAG small: ${fmt3(p0)} -> ${fmt3(p1)} pulses ${pulses0}->${main.pulseCount} label="${main.gapLabelText}" dimmed=${main.gapLabelDimmed}`)
    expect(sawDragging).toBe(true)
    expect(main.isDragging).toBe(false)
    expectTrue(p1.x < p0.x - 5, `armchair moved left by > 5 cm (from ${p0.x.toFixed(1)} to ${p1.x.toFixed(1)})`)
    expectClose(w1.y, w0.y, 0.01, "armchair world y unchanged")
    expectClose(p1.z, p0.z, 1.0, "armchair z unchanged for a pure-x drag")
    expectTrue(Math.abs(r1.dot(r0)) > 0.99999, "armchair rotation unchanged")
    expect(main.pulseCount).toBe(pulses0)
    expect(main.gapLabelText).toBe("Ping to re-check")
    expect(main.gapLabelDimmed).toBe(true)
    const gl = textOf("GapLabel")
    expectTrue(gl.textFill.color.w < 0.75, "gap label alpha dimmed, got " + fmt4(gl.textFill.color))

    // ---- Blocking: drag hard right into the coffee table (x 30..90)
    await ray.drag(chair, new vec3(4, 0, 0), 1500)
    await sleep(150)
    const pT = main.getArmchairPosition()
    log("C3 BLOCK table: armchair local=" + fmt3(pT))
    expectTrue(pT.x + 42.5 <= 30 + 0.05, `armchair max x ${(pT.x + 42.5).toFixed(2)} must not pass coffee table min x 30`)
    expectClose(pT.x, -12.5, 1.0, "armchair stops against coffee table (centre x)")
    expect(main.pulseCount).toBe(pulses0)

    // ---- Blocking: drag hard left into the left wall (x = -200)
    await ray.drag(chair, new vec3(-6, 0, 0), 1500)
    await sleep(150)
    const pW = main.getArmchairPosition()
    log("C3 BLOCK wall: armchair local=" + fmt3(pW))
    expectTrue(pW.x - 42.5 >= -200 - 0.05, `armchair min x ${(pW.x - 42.5).toFixed(2)} must stay inside left wall -200`)
    expectClose(pW.x, -157.5, 1.0, "armchair stops against left wall (centre x)")

    // ---- Blocking: drag toward the far wall into the DeskChair (z -392.5..-347.5)
    await ray.drag(chair, new vec3(0, 0, -4), 1500)
    await sleep(150)
    const pF = main.getArmchairPosition()
    log("C3 BLOCK furniture(-z): armchair local=" + fmt3(pF))
    expectTrue(pF.z - 42.5 >= -347.5 - 0.05, `armchair min z ${(pF.z - 42.5).toFixed(2)} must not enter DeskChair (max z -347.5)`)
    expectClose(pF.z, -305, 1.0, "armchair stops against DeskChair (centre z)")
    expectClose(chairObj.getTransform().getWorldPosition().y, w0.y, 0.01, "armchair world y unchanged after all drags")
    expectTrue(Math.abs(chairObj.getTransform().getWorldRotation().dot(r0)) > 0.99999, "rotation unchanged after all drags")
    expect(main.pulseCount).toBe(pulses0)
    expect(main.isDragging).toBe(false)
    log("C3 PATH hover=" + hoverPath + "; drag=LEAF head-ray IK interactor (DefaultLeafInteractor)")
    log("C3 PASS")
  }
}
