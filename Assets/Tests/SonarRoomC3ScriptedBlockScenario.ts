// Criterion 3 (fallback / cross-check): blocking via the scripted moveArmchairTo surface.
// Input path: SCRIPTED - SonarRoomMain.moveArmchairTo (same resolveArmchairMove as a drag).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {getMain, log, fmt3, expectClose} from "./SonarRoomLeafHelpers"

@component
export class SonarRoomC3ScriptedBlockScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    expect(main.requestPing("leaf-scripted")).toBe(true)
    expect(main.gapLabelText).toBe("60 cm, too tight")
    const y0 = main.getArmchairPosition().y

    const a = main.moveArmchairTo(50, -250)
    log("C3S table: " + fmt3(a))
    expectClose(a.x, -12.5, 0.05, "moveArmchairTo(50,-250) clamps at coffee table")
    expectClose(a.y, y0, 0.01, "y unchanged")
    expect(main.isDragging).toBe(false)
    expect(main.gapLabelText).toBe("Ping to re-check")
    expect(main.gapLabelDimmed).toBe(true)

    const b = main.moveArmchairTo(-500, -250)
    log("C3S left wall: " + fmt3(b))
    expectClose(b.x, -157.5, 0.05, "moveArmchairTo(-500,-250) clamps at left wall")

    const c = main.moveArmchairTo(-157.5, -900)
    log("C3S -z furniture: " + fmt3(c))
    expectClose(c.z, -305, 0.05, "moveArmchairTo(-157.5,-900) stops at DeskChair")

    const d = main.moveArmchairTo(0, 400)
    log("C3S near wall: " + fmt3(d))
    expectClose(d.z, 50 - 42.5, 0.05, "moving toward +z stops at near wall (z max 50)")

    await sleep(100)
    expect(main.pulseCount).toBe(1)
    log("C3S PATH scripted moveArmchairTo")
    log("C3S PASS")
  }
}
