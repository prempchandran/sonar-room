import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {SonarRoomC1PulseScenario} from "./SonarRoomC1PulseScenario"
import {SonarRoomC2GapScenario} from "./SonarRoomC2GapScenario"
import {SonarRoomC3DragScenario} from "./SonarRoomC3DragScenario"
import {SonarRoomC3ScriptedBlockScenario} from "./SonarRoomC3ScriptedBlockScenario"
import {SonarRoomC4RemeasureScenario} from "./SonarRoomC4RemeasureScenario"
import {SonarRoomC5CooldownScenario} from "./SonarRoomC5CooldownScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "c1-floor-pinch-pulse-rings", typename: SonarRoomC1PulseScenario.getTypeName()},
    {id: "c2-first-pulse-gap-amber", typename: SonarRoomC2GapScenario.getTypeName()},
    {id: "c3-hover-drag-block", typename: SonarRoomC3DragScenario.getTypeName()},
    {id: "c3s-scripted-blocking", typename: SonarRoomC3ScriptedBlockScenario.getTypeName()},
    {id: "c4-remeasure-after-move", typename: SonarRoomC4RemeasureScenario.getTypeName()},
    {id: "c5-ping-cooldown", typename: SonarRoomC5CooldownScenario.getTypeName()},
  ]
}
