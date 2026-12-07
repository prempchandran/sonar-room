// Criterion 2: on the first pulse, the armchair/coffee-table gap glows amber with
// "60 cm, too tight", in view from the start position.
// Input path: REAL IK - simulated right hand pinches the Floor Interactable.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {
  getMain, getInteractable, log, materialColorOf, rgbClose, fmt4, fmt3, AMBER, expectTrue, textOf, textVisible,
  projectToScreen, inView,
} from "./SonarRoomLeafHelpers"

@component
export class SonarRoomC2GapScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    expect(main.gapState).toBe("none")
    expect(main.gapLabelText).toBe("")
    const arm = main.getArmchairPosition()
    log("C2 armchair local=" + fmt3(arm))
    expect(Math.abs(arm.x - -72.5) < 0.5).toBe(true)

    await LeafHandInteractor.get("right").trigger(getInteractable("Floor"))
    log("C2 PATH real-IK right-hand pinch on Floor")
    await sleep(100)

    expect(main.pulseCount).toBe(1)
    expect(main.gapCm).toBe(60)
    expect(main.gapState).toBe("tight")
    expect(main.gapLabelText).toBe("60 cm, too tight")
    expect(main.gapLabelDimmed).toBe(false)

    // Amber glow: gap strip visual enabled + amber material; label amber.
    const strip = findSceneObjectByName("GapStripVisual")
    expectTrue(!!strip && strip.isEnabledInHierarchy, "GapStripVisual enabled")
    const sc = materialColorOf("GapStripVisual")
    log("C2 gap strip colour=" + fmt4(sc))
    expectTrue(rgbClose(sc, AMBER), `gap strip amber, got ${fmt4(sc)}`)
    const label = textOf("GapLabel")
    expectTrue(textVisible(label), "GapLabel text visible")
    const lc = label.textFill.color
    log("C2 gap label colour=" + fmt4(lc))
    expectTrue(rgbClose(lc, AMBER), `gap label amber, got ${fmt4(lc)}`)

    // In view from the start position (camera has not moved; room anchored to it).
    const cam = main.cameraObject
    const labelP = projectToScreen(cam, label.getSceneObject().getTransform().getWorldPosition())
    const stripP = projectToScreen(cam, findSceneObjectByName("GapStrip").getTransform().getWorldPosition())
    log(`C2 label screen=(${labelP.screen.x.toFixed(3)},${labelP.screen.y.toFixed(3)}) inFront=${labelP.inFront}; ` +
      `strip screen=(${stripP.screen.x.toFixed(3)},${stripP.screen.y.toFixed(3)}) inFront=${stripP.inFront}`)
    const camPos = cam.getTransform().getWorldPosition()
    const toLabel = label.getSceneObject().getTransform().getWorldPosition().sub(camPos).normalize()
    const angleDeg = Math.acos(Math.max(-1, Math.min(1, toLabel.dot(cam.getTransform().back)))) * 180 / Math.PI
    log(`C2 label angle off camera forward=${angleDeg.toFixed(1)} deg`)
    // Strip extent: GapStripVisual local scale = (width x, 1, depth z) around GapStrip.
    const stripRoot = findSceneObjectByName("GapStrip").getTransform().getWorldPosition()
    const sScale = strip.getTransform().getLocalScale()
    const farEdge = stripRoot.add(new vec3(0, 0, -sScale.z / 2))
    const nearEdge = stripRoot.add(new vec3(0, 0, sScale.z / 2))
    const farP = projectToScreen(cam, farEdge)
    const nearP = projectToScreen(cam, nearEdge)
    log(`C2 strip size=(${sScale.x.toFixed(1)} x ${sScale.z.toFixed(1)}) far-edge screen y=${farP.screen.y.toFixed(3)} near-edge screen y=${nearP.screen.y.toFixed(3)}`)
    log(`C2 VIEW label=${inView(labelP)} stripCentre=${inView(stripP)} stripFarEdge=${inView(farP)} stripNearEdge=${inView(nearP)}`)
    expectTrue(inView(labelP), "gap label inside the start camera's view frustum")
    expectTrue(inView(farP), "at least the far part of the amber gap strip is inside the start camera's view")

    // Light curtain: rises ~1 m from the strip, amber, readable at eye level from the start view.
    expectTrue(main.gapCurtainVisible === true, "gap light curtain visible")
    const cc = main.gapCurtainColor
    log("C2 curtain colour=" + (cc ? fmt4(cc) : "null"))
    expectTrue(!!cc && rgbClose(cc, AMBER), `gap curtain amber, got ${cc ? fmt4(cc) : "null"}`)
    const curtainMidP = projectToScreen(cam, stripRoot.add(new vec3(0, 50, 0)))
    log(`C2 curtain mid-height screen=(${curtainMidP.screen.x.toFixed(3)},${curtainMidP.screen.y.toFixed(3)}) inView=${inView(curtainMidP)}`)
    expectTrue(inView(curtainMidP), "gap curtain at 50 cm height is inside the start camera's view")

    // Gap-pair distance labels: fully inside the start view, clear of the gap label and curtain.
    await sleep(700) // pulse reaches the armchair/table ~0.5-0.6 s after firing
    const gapLabelPos = label.getSceneObject().getTransform().getWorldPosition()
    const LABEL_HALF_W = 12 // "2.2 m" at secondary size
    const GAP_LABEL_HALF_W = 50 // "60 cm, too tight" at primary size
    const curtainTopY = stripRoot.y + 100
    for (const id of ["Armchair", "CoffeeTable"]) {
      const p = main.labelsUI.getFurnitureLabelWorldPos(id)
      expectTrue(!!p, `${id} distance label visible`)
      const left = projectToScreen(cam, p.add(new vec3(-LABEL_HALF_W, 0, 0)))
      const right = projectToScreen(cam, p.add(new vec3(LABEL_HALF_W, 0, 0)))
      log(`C2 ${id} label world=${fmt3(p)} screen x ${left.screen.x.toFixed(3)}..${right.screen.x.toFixed(3)} y=${left.screen.y.toFixed(3)}`)
      expectTrue(inView(left) && inView(right), `${id} distance label fully inside the start view (not clipped)`)
      const dx = Math.abs(p.x - gapLabelPos.x)
      const dy = Math.abs(p.y - gapLabelPos.y)
      expectTrue(dx > GAP_LABEL_HALF_W + LABEL_HALF_W || dy > 20, `${id} label clear of the gap label (dx=${dx.toFixed(1)} dy=${dy.toFixed(1)})`)
      const inCurtainX = Math.abs(p.x - stripRoot.x) < sScale.x / 2 + LABEL_HALF_W
      expectTrue(!inCurtainX || p.y >= curtainTopY, `${id} label clear of the gap curtain`)
    }
    if (!inView(stripP)) {
      log("C2 FINDING strip centre is outside the start view (screen y=" + stripP.screen.y.toFixed(3) + "); only part of the floor glow is in frame")
    }
    log("C2 PASS")
  }
}
