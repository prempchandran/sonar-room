/**
 * SonarRoomPingInput.ts
 * Owns: an IK Interactable on every fixed surface it is given (floor, walls,
 * ceiling, fixed furniture). A trigger end (pinch release, either hand, or a
 * mouse click in Interactive Preview) on any of them emits onPingRequested(source).
 * The armchair is never passed in, so grab/drag/release never pings.
 * No cooldown logic here (Main/State own it). No Text/UIKit.
 * @inputs: none.
 * Must not: touch siblings in onAwake; attach() must be called after colliders exist.
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import type { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { LOG_TAG, SonarEvent } from "./SonarRoomSceneContracts";

@component
export class SonarRoomPingInput extends BaseScriptComponent {
  /** Payload = source SceneObject name. */
  readonly onPingRequested: SonarEvent<string> = new SonarEvent<string>();

  private attached: SceneObject[] = [];

  onAwake(): void {
    // Intentionally empty: nothing cross-component at awake.
  }

  /** Adds an Interactable (reused if present) to each new target. Returns total attached count. */
  attach(targets: SceneObject[]): number {
    const list: SceneObject[] = targets || [];
    for (let i = 0; i < list.length; i++) {
      const target: SceneObject = list[i];
      if (!target || this.attached.indexOf(target) >= 0) {
        continue;
      }
      let interactable: Interactable = target.getComponent(Interactable.getTypeName()) as Interactable;
      if (!interactable) {
        interactable = target.createComponent(Interactable.getTypeName()) as Interactable;
      }
      if (!interactable) {
        print(`${LOG_TAG} PING_INPUT failed to attach Interactable to ${target.name}`);
        continue;
      }
      const sourceName: string = target.name;
      interactable.onTriggerEnd.add((_e: InteractorEvent): void => {
        this.onPingRequested.invoke(sourceName);
      });
      this.attached.push(target);
    }
    print(`${LOG_TAG} PING_INPUT attached=${this.attached.length}`);
    return this.attached.length;
  }

  /** LEAF helper: emits a ping as if the named surface were pinched. */
  simulatePinch(source: string): void {
    this.onPingRequested.invoke(source);
  }

  getAttachedCount(): number {
    return this.attached.length;
  }
}
