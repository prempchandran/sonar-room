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
    if (!inView(stripP)) {
      log("C2 FINDING strip centre is outside the start view (screen y=" + stripP.screen.y.toFixed(3) + "); only part of the floor glow is in frame")
    }
    log("C2 PASS")
  }
}
