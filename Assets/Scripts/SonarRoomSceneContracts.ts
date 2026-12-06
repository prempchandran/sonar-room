/**
 * SonarRoomSceneContracts.ts
 * Owns: stable authored SceneObject names, the log tag, a tiny typed event
 * class, colour constants and the runtime SurfaceHandle shape shared by
 * SceneBuild / PulseController / ArmchairController / Main.
 * @inputs: none (plain TS module).
 * Must not: touch the scene, create components, or import UI modules.
 */
import { BoxSpec } from "./SonarRoomLayout";

export const LOG_TAG = "[SonarRoom]";

/** Authored hierarchy (bootstrap creates these; scripts never create them). */
export const SCENE_NAMES = {
  root: "SonarRoomRoot",
  roomGroup: "Room",
  furnitureGroup: "Furniture",
  overlayGroup: "Overlay",
  uiGroup: "UI",
  gapStrip: "GapStrip",
  pulseRings: "PulseRings",
  room: ["Floor", "Ceiling", "WallNear", "WallFar", "WallLeft", "WallRight", "Door", "Window"],
  furniture: ["Sofa", "CoffeeTable", "Armchair", "Bookshelf", "Desk", "DeskChair"],
  ui: ["PingHint", "GapLabel", "DragHint", "FurnitureDistanceLabels", "RingLabels"],
};

/** Child names created at runtime by SonarRoomSceneBuild under each authored box object. */
export const RUNTIME_CHILD = {
  visual: "Visual",
  pulseOutline: "PulseOutline",
  hoverOutline: "HoverOutline",
  frame: "Frame",
  gapStripVisual: "GapStripVisual",
};

/** Palette (additive display: no black / dark fills). */
export const COLORS = {
  teal: new vec4(0.18, 0.902, 0.839, 1.0), // #2EE6D6
  amber: new vec4(1.0, 0.69, 0.125, 1.0), // #FFB020
  softWhite: new vec4(0.949, 0.965, 0.973, 1.0), // #F2F6F8
  roomFill: new vec4(0.72, 0.8, 0.9, 0.12),
  furnitureFill: new vec4(0.8, 0.86, 0.93, 0.22),
  frame: new vec4(0.85, 0.9, 0.95, 0.5),
};

/** Minimal typed event (avoids depending on a package Event path). */
export class SonarEvent<T> {
  private callbacks: ((value: T) => void)[] = [];

  add(cb: (value: T) => void): (value: T) => void {
    this.callbacks.push(cb);
    return cb;
  }

  remove(cb: (value: T) => void): void {
    const i = this.callbacks.indexOf(cb);
    if (i >= 0) {
      this.callbacks.splice(i, 1);
    }
  }

  invoke(value: T): void {
    const list = this.callbacks.slice();
    for (let i = 0; i < list.length; i++) {
      list[i](value);
    }
  }
}

/** Runtime handle for one authored box (room surface or furniture), produced by SonarRoomSceneBuild.build(). */
export interface SurfaceHandle {
  spec: BoxSpec;
  sceneObject: SceneObject;
  /** Filled box faces (null for outline-only door/window). */
  faceVisual: RenderMeshVisual | null;
  /** Per-object cloned unlit material for the faces (null when no faces). */
  faceMaterial: Material | null;
  /** Resting face colour; PulseController restores to this after the glow. */
  baseFaceColor: vec4;
  /** Edge outline shown by the pulse (furniture only), disabled by default. */
  pulseOutlineObject: SceneObject | null;
  pulseOutlineMaterial: Material | null;
  /** Edge outline shown on hover (draggable furniture only), disabled by default. */
  hoverOutlineObject: SceneObject | null;
  hoverOutlineMaterial: Material | null;
}

/** Furniture-reached payload emitted by SonarRoomPulseController.onFurnitureReached. */
export interface FurnitureReachedEvent {
  id: string;
  horizontalDistanceCm: number;
}
