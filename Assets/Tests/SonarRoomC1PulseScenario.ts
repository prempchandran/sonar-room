// Criterion 1: pinching empty floor fires a teal pulse that sweeps the room's surfaces;
// distance rings (1 m, 2 m, 3 m) appear on the floor and fade after about 4 s.
// Input path: REAL IK - simulated right hand pinches the Floor Interactable (LeafHandInteractor).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {
  getMain, getInteractable, log, materialColorOf, rgbClose, fmt4, TEAL, expectTrue, findText, textVisible,
} from "./SonarRoomLeafHelpers"

@component
export class SonarRoomC1PulseScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    const floor = getInteractable("Floor")
    expect(main.pulseCount).toBe(0)
    expect(main.ringsVisible).toBe(false)
    expect(main.pingHintVisible).toBe(true)

    const hand = LeafHandInteractor.get("right")
    // hand.trigger resolves only after the pinch-release gesture animation, so stamp the
    // ping time the frame pulseCount flips rather than when trigger() returns.
    let tPing = -1
    await Promise.all([
      hand.trigger(floor),
      waitUntil(() => main.pulseCount >= 1, 10000, () => "pinch on Floor never fired a pulse").then(() => { tPing = getTime() }),
    ])
    log(`C1 trigger returned ${(getTime() - tPing).toFixed(2)}s after the pulse; ringsDurationSec=${main.pulse.ringsDurationSec}`)
    log("C1 PATH real-IK right-hand pinch on Floor")

    // Pulse fired (teal), rings visible immediately.
    expect(main.pulseCount).toBe(1)
    expect(main.pulse.pulseIndex).toBe(1) // matches "PULSE fire #1"
    expect(main.ringsVisible).toBe(true)
    expect(main.pingHintVisible).toBe(false)
    expectTrue(rgbClose(main.pulse.pulseColor, TEAL), `pulseColor teal, got ${fmt4(main.pulse.pulseColor)}`)

    const rings = findSceneObjectByName("DistanceRings")
    expectTrue(!!rings && rings.isEnabledInHierarchy, "DistanceRings mesh enabled after ping")
    const ringColor = materialColorOf("DistanceRings")
    expectTrue(rgbClose(ringColor, TEAL), `DistanceRings colour teal, got ${fmt4(ringColor)}`)
    await sleep(50)
    expectTrue(main.pulse.waveActive, "wavefront expanding after ping")

    // Ring labels 1 m / 2 m / 3 m
    expect(main.labelsUI.areRingLabelsVisible()).toBe(true)
    const ringsRoot = findSceneObjectByName("RingLabels")
    expectTrue(!!ringsRoot, "RingLabels root exists")
    const texts: string[] = []
    for (let i = 0; i < ringsRoot.getChildrenCount(); i++) {
      const t = findText(ringsRoot.getChild(i))
      if (t && textVisible(t)) texts.push(t.text)
    }
    log("C1 ring label texts=" + JSON.stringify(texts))
    expectTrue(texts.indexOf("1 m") >= 0 && texts.indexOf("2 m") >= 0 && texts.indexOf("3 m") >= 0,
      "ring labels include 1 m, 2 m, 3 m: " + JSON.stringify(texts))

    // Sweep: furniture outlines/labels appear and a far wall glows teal as the wavefront arrives.
    await sleep(1000) // t ~ 1.05 s: wavefront radius ~420 cm
    const table = findSceneObjectByName("CoffeeTable")
    let tableOutlineOn = false
    for (let i = 0; i < table.getChildrenCount(); i++) {
      const c = table.getChild(i)
      if (c.name === "PulseOutline") tableOutlineOn = c.enabled
    }
    expectTrue(tableOutlineOn, "CoffeeTable pulse outline shown after the wavefront reaches it")
    expectTrue(main.labelsUI.getVisibleFurnitureLabelCount() > 0, "furniture distance labels shown during sweep")
    const wallFar = findSceneObjectByName("WallFar")
    let wallVis: SceneObject | null = null
    for (let i = 0; i < wallFar.getChildrenCount(); i++) {
      if (wallFar.getChild(i).name === "Visual") wallVis = wallFar.getChild(i)
    }
    await sleep(250) // WallFar arrival ~1.12 s
    const wc = (wallVis.getComponent("Component.RenderMeshVisual") as RenderMeshVisual).mainMaterial.mainPass.baseColor as vec4
    log("C1 WallFar face colour during glow=" + fmt4(wc))
    expectTrue(wc.x < 0.6, `WallFar face tinted toward teal during sweep (r < 0.6), got ${fmt4(wc)}`)

    // Measure how long the rings actually stay up; brief says "fade after about 4 s".
    await waitUntil(() => !main.ringsVisible, 8000, () => "rings never hid")
    const ringLife = getTime() - tPing
    log(`C1 rings hid after ${ringLife.toFixed(2)}s`)
    expectTrue(ringLife >= 3.5 && ringLife <= 4.6, `rings visible ~4 s (3.5..4.6), got ${ringLife.toFixed(2)}s`)
    while (getTime() - tPing < 4.5) await sleep(100)
    log(`C1 t=${(getTime() - tPing).toFixed(2)}s ringsVisible=${main.ringsVisible} ringLabels=${main.labelsUI.areRingLabelsVisible()}`)
    expect(main.ringsVisible).toBe(false)
    expect(main.labelsUI.areRingLabelsVisible()).toBe(false)
    expectTrue(!rings.enabled, "DistanceRings mesh disabled after ~4 s")
    expect(main.pulseCount).toBe(1)
    log("C1 PASS")
  }
}
