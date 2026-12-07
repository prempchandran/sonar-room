/**
 * SonarRoomMain.ts  (@component on SonarRoomRoot)
 * Owns: orchestration only - PingInput -> State cooldown -> PulseController +
 * gap measurement -> LabelsUI; Armchair hover/drag events -> LabelsUI stale /
 * drag hint. Exposes the LEAF test surface (getters + requestPing + moveArmchairTo).
 * @inputs: sceneBuild, pingInput, pulse, armchair, labelsUI, cameraObject + tunables.
 * Must not: create Text / UIKit components, build geometry, or call any sibling
 * component from onAwake (all cross-component work happens in onStart).
 * Logs: "[SonarRoom] PING #n", "[SonarRoom] PING_IGNORED cooldown",
 *       "[SonarRoom] GAP <cm> cm <state>", "[SonarRoom] DRAG start|end x,z",
 *       "[SonarRoom] DRAG_BLOCKED <id>", "[SonarRoom] ANCHOR origin=x,y,z".
 * Anchoring: at OnStart the room is anchored to the wearer's start pose
 * (translation only, heading -Z): roomOrigin = camera world pos - (0, eyeHeightCm, 0).
 * Room-local (0,0,0) = the wearer's start point on the floor; LEAF positions are room-local.
 * Size reason: single orchestration entry (lifecycle + anchoring + LEAF surface + event routing); splitting would scatter one state machine.
 */
import { SonarRoomLabelsUI } from "./SonarRoomLabelsUI";
import { SonarRoomSceneBuild } from "./SonarRoomSceneBuild";
import { SonarRoomPingInput } from "./SonarRoomPingInput";
import { SonarRoomPulseController } from "./SonarRoomPulseController";
import { SonarRoomArmchairController } from "./SonarRoomArmchairController";
import { SonarRoomState, GapState } from "./SonarRoomState";
import { buildRoomLayout, boxToAabb, findBox, RoomLayout, Aabb, localToWorld, worldToLocal } from "./SonarRoomLayout";
import { horizontalGapCm, roundTo, gapRegion, nearestPointDistanceCm, Obstacle } from "./SonarRoomGap";
import { LOG_TAG, COLORS, SurfaceHandle, FurnitureReachedEvent } from "./SonarRoomSceneContracts";

const STALE_TEXT = "Ping to re-check";
// Armchair / coffee-table distance labels stay within this half-angle of the start view.
const GAP_PAIR_LABEL_HALF_ANGLE_DEG = 14;
const GAP_PAIR_LABEL_HALF_WIDTH_CM = 12;
// Table label sits at least this far above the gap label (and above the table top).
const GAP_PAIR_LABEL_CLEARANCE_CM = 40;

@component
export class SonarRoomMain extends BaseScriptComponent {
  // Inspector toggle: wireframe every collider (Hard Rule 6.7). Applied after the room is built.
  @input
  debugColliders: boolean = false;

  @input
  sceneBuild!: SonarRoomSceneBuild;

  @input
  pingInput!: SonarRoomPingInput;

  @input
  pulse!: SonarRoomPulseController;

  @input
  armchair!: SonarRoomArmchairController;

  @input
  labelsUI!: SonarRoomLabelsUI;

  // The scene camera (user head); pulse origin = its position projected to the floor.
  @input
  cameraObject!: SceneObject;

  @input
  @hint("Second pinch within this many seconds of a pulse is ignored")
  pingCooldownSec: number = 0.5;

  @input
  @hint("Gap at or above this is 'clear' (teal)")
  clearThresholdCm: number = 80;

  @input
  @hint("Gap label rounding step (cm)")
  gapRoundStepCm: number = 5;

  @input
  @hint("Wearer eye height above the floor (cm). Room floor = camera start Y - this.")
  eyeHeightCm: number = 150;

  @input
  @hint("Ping hint position in room-local cm (origin = start point on the floor)")
  pingHintLocalPos: vec3 = new vec3(-30, 70, -200);

  @input
  @hint("Gap label height above the floor (raised into the Specs FOV)")
  gapLabelHeightCm: number = 60;

  @input
  @hint("Furniture / drag labels sit this far above the object's top")
  labelLiftCm: number = 15;

  @input
  @hint("Ring labels sit this far above the floor")
  ringLabelLiftCm: number = 5;

  private state: SonarRoomState = new SonarRoomState();
  private layout: RoomLayout | null = null;
  private tableAabb: Aabb | null = null;
  private started: boolean = false;
  private hovered: boolean = false;
  private pingHintShown: boolean = true;
  private roomOrigin: vec3 = vec3.zero();

  // ---------------------------------------------------------------- lifecycle

  onAwake(): void {
    const missing: string[] = [];
    if (!this.sceneBuild) missing.push("sceneBuild");
    if (!this.pingInput) missing.push("pingInput");
    if (!this.pulse) missing.push("pulse");
    if (!this.armchair) missing.push("armchair");
    if (!this.labelsUI) missing.push("labelsUI");
    if (!this.cameraObject) missing.push("cameraObject");
    if (missing.length > 0) {
      print(LOG_TAG + " ERROR SonarRoomMain: required @input not wired: " + missing.join(", "));
      return;
    }
    // Siblings may not have awoken yet: every cross-component call waits for OnStart.
    this.createEvent("OnStartEvent").bind(() => this.onStart());
  }

  private onStart(): void {
    // Anchor the room to the wearer's start pose (translation only) BEFORE building anything.
    const c = this.cameraPos();
    this.roomOrigin = new vec3(c.x, c.y - this.eyeHeightCm, c.z);
    print(
      LOG_TAG +
        " ANCHOR origin=" +
        this.roomOrigin.x.toFixed(1) +
        "," +
        this.roomOrigin.y.toFixed(1) +
        "," +
        this.roomOrigin.z.toFixed(1)
    );
    const layout = buildRoomLayout(this.roomOrigin);
    this.layout = layout;
    this.placePingHint();
    const tableSpec = findBox(layout, layout.coffeeTableId);
    this.tableAabb = tableSpec ? boxToAabb(tableSpec.centerCm, tableSpec.sizeCm) : null;

    const handles: SurfaceHandle[] = this.sceneBuild.build(layout);

    // Pulse
    this.pulse.init(handles, layout.inner);
    this.pulse.onFurnitureReached.add((e: FurnitureReachedEvent) => this.onFurnitureReached(e));

    // Armchair (draggable) - obstacles are every other furniture box.
    const obstacles: Obstacle[] = [];
    let armHandle: SurfaceHandle | null = null;
    for (let i = 0; i < handles.length; i++) {
      const h = handles[i];
      if (h.spec.id === layout.armchairId) {
        armHandle = h;
      } else if (h.spec.kind === "furniture") {
        obstacles.push({ id: h.spec.id, box: boxToAabb(h.spec.centerCm, h.spec.sizeCm) });
      }
    }
    if (armHandle) {
      this.armchair.init(armHandle, obstacles, layout.inner);
    } else {
      print(LOG_TAG + " ERROR armchair handle missing - check Furniture/Armchair");
    }
    this.armchair.onHoverChanged.add((h: boolean) => this.onHoverChanged(h));
    this.armchair.onDragStart.add((p: vec3) => this.onDragStart(p));
    this.armchair.onDragMove.add((p: vec3) => this.onDragMove(p));
    this.armchair.onDragEnd.add((p: vec3) => this.onDragEnd(p));
    this.armchair.onBlocked.add((id: string) => print(LOG_TAG + " DRAG_BLOCKED " + id));

    // Ping surfaces: every pingable box (never the armchair).
    this.pingInput.onPingRequested.add((src: string) => {
      this.requestPing(src);
    });
    const targets: SceneObject[] = [];
    for (let i = 0; i < handles.length; i++) {
      if (handles[i].spec.pingable && !handles[i].spec.draggable) {
        targets.push(handles[i].sceneObject);
      }
    }
    this.pingInput.attach(targets);

    // Opening presentation.
    this.labelsUI.setPingHintVisible(true);
    this.labelsUI.hideGapLabel();
    this.labelsUI.hideDragHint();
    this.pingHintShown = true;

    if (this.debugColliders) {
      this.setColliderDebugAll(this.getSceneObject(), true);
    }
    this.started = true;
    print(LOG_TAG + " READY surfaces=" + targets.length + " cooldown=" + this.pingCooldownSec);
  }

  // ---------------------------------------------------------------- LEAF surface

  get pulseCount(): number {
    return this.state.pulseCount;
  }
  get ignoredPingCount(): number {
    return this.state.ignoredPingCount;
  }
  get gapCm(): number {
    return this.state.gapCm;
  }
  get gapState(): GapState {
    return this.state.gapState;
  }
  get gapLabelText(): string {
    return this.started ? this.labelsUI.getGapLabelText() : "";
  }
  get gapLabelDimmed(): boolean {
    return this.started ? this.labelsUI.isGapLabelDimmed() : false;
  }
  get ringsVisible(): boolean {
    return this.started ? this.pulse.ringsVisible : false;
  }
  get isDragging(): boolean {
    return this.started ? this.armchair.isDragging : false;
  }
  get hoverActive(): boolean {
    return this.hovered;
  }
  get pingHintVisible(): boolean {
    return this.pingHintShown;
  }
  get gapCurtainVisible(): boolean {
    return this.started ? this.sceneBuild.isGapCurtainVisible() : false;
  }
  get gapCurtainColor(): vec4 | null {
    return this.started ? this.sceneBuild.getGapCurtainColor() : null;
  }
  get isStarted(): boolean {
    return this.started;
  }

  /** World position of room-local (0,0,0): the wearer's start point on the floor. */
  getRoomOrigin(): vec3 {
    return new vec3(this.roomOrigin.x, this.roomOrigin.y, this.roomOrigin.z);
  }

  /** Armchair centre in ROOM-LOCAL cm (start: -72.5, 45, -250). */
  getArmchairPosition(): vec3 {
    return worldToLocal(this.roomOrigin, this.armchair.getPosition());
  }

  /**
   * LEAF helper: slide the armchair (same blocking as a drag); never pings.
   * x, z are ROOM-LOCAL cm (origin = wearer start point on the floor, -Z ahead).
   * Returns the resulting ROOM-LOCAL centre.
   */
  moveArmchairTo(x: number, z: number): vec3 {
    const w = localToWorld(this.roomOrigin, new vec3(x, 0, z));
    return worldToLocal(this.roomOrigin, this.armchair.moveTo(w.x, w.z));
  }

  /** Fires a ping unless inside the cooldown. Returns true if a pulse fired. */
  requestPing(source: string): boolean {
    if (!this.started) {
      return false;
    }
    if (!this.state.tryConsumePing(getTime(), this.pingCooldownSec)) {
      print(LOG_TAG + " PING_IGNORED cooldown (" + source + ")");
      return false;
    }
    print(LOG_TAG + " PING #" + this.state.pulseCount + " source=" + source);

    if (this.pingHintShown) {
      this.pingHintShown = false;
      this.labelsUI.setPingHintVisible(false);
    }

    const origin = this.floorOrigin();
    this.pulse.fire(origin);
    this.showRingLabels(origin);
    this.measureGap();
    return true;
  }

  // ---------------------------------------------------------------- ping internals

  private cameraPos(): vec3 {
    return this.cameraObject.getTransform().getWorldPosition();
  }

  private get floorWorldY(): number {
    return this.layout ? this.layout.floorY : this.roomOrigin.y;
  }

  /** Moves the authored UI/PingHint host to the anchored room-local position. */
  private placePingHint(): void {
    let host: SceneObject | null = this.labelsUI.pingHintRoot ? this.labelsUI.pingHintRoot : null;
    if (!host) {
      host = this.findByName(this.getSceneObject(), "PingHint");
    }
    if (!host) {
      print(LOG_TAG + " WARN PingHint host not found - hint keeps its authored position");
      return;
    }
    host.getTransform().setWorldPosition(localToWorld(this.roomOrigin, this.pingHintLocalPos));
  }

  private findByName(root: SceneObject, name: string): SceneObject | null {
    if (root.name === name) {
      return root;
    }
    for (let i = 0; i < root.getChildrenCount(); i++) {
      const f = this.findByName(root.getChild(i), name);
      if (f) {
        return f;
      }
    }
    return null;
  }

  private floorOrigin(): vec3 {
    const c = this.cameraPos();
    const inner = this.layout!.inner;
    const x = Math.min(inner.max.x - 1, Math.max(inner.min.x + 1, c.x));
    const z = Math.min(inner.max.z - 1, Math.max(inner.min.z + 1, c.z));
    return new vec3(x, this.floorWorldY + 0.5, z);
  }

  private showRingLabels(origin: vec3): void {
    // Camera looks down its local -Z, i.e. transform.back.
    const look = this.cameraObject.getTransform().back;
    let dx = look.x;
    let dz = look.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len < 1e-3) {
      dx = 0;
      dz = -1;
    } else {
      dx /= len;
      dz /= len;
    }
    const positions: vec3[] = [];
    const texts: string[] = [];
    const radii = [100, 200, 300];
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      positions.push(new vec3(origin.x + dx * r, this.floorWorldY + this.ringLabelLiftCm, origin.z + dz * r));
      texts.push(r / 100 + " m");
    }
    this.labelsUI.showRingLabels(positions, texts, this.pulse.ringsDurationSec);
  }

  private measureGap(): void {
    if (!this.tableAabb) {
      return;
    }
    const armAabb = this.armchair.getAabb();
    const raw = horizontalGapCm(armAabb, this.tableAabb);
    const cm = roundTo(raw, this.gapRoundStepCm);
    const st = this.state.setGap(cm, this.clearThresholdCm);
    const text = SonarRoomState.formatGapText(cm, st);
    const region = gapRegion(armAabb, this.tableAabb);
    const color = st === "clear" ? COLORS.teal : COLORS.amber;
    this.sceneBuild.showGapStrip(region, this.floorWorldY, color);
    const labelPos = new vec3(
      (region.minX + region.maxX) / 2,
      this.floorWorldY + this.gapLabelHeightCm,
      (region.minZ + region.maxZ) / 2
    );
    this.labelsUI.showGapLabel(text, st === "clear" ? "clear" : "tight", labelPos);
    this.labelsUI.setGapLabelStale(false, STALE_TEXT);
    print(LOG_TAG + " GAP " + cm + " cm " + st + " (raw " + raw.toFixed(1) + ")");
  }

  private onFurnitureReached(e: FurnitureReachedEvent): void {
    if (!this.layout) {
      return;
    }
    let box: Aabb | null = null;
    if (e.id === this.layout.armchairId) {
      box = this.armchair.getAabb();
    } else {
      const spec = findBox(this.layout, e.id);
      if (spec) box = boxToAabb(spec.centerCm, spec.sizeCm);
    }
    if (!box) {
      return;
    }
    const dist = nearestPointDistanceCm(this.cameraPos(), box);
    let labelX = (box.min.x + box.max.x) / 2;
    let labelY = box.max.y + this.labelLiftCm;
    const labelZ = (box.min.z + box.max.z) / 2;
    if (e.id === this.layout.coffeeTableId || e.id === this.layout.armchairId) {
      // The gap pair sits in the start view: pull their labels inward so the narrow
      // Specs FOV doesn't clip them, and lift the table's label clear of the gap label.
      const depth = Math.abs(labelZ - this.roomOrigin.z);
      const maxOff = Math.max(0, depth * Math.tan(GAP_PAIR_LABEL_HALF_ANGLE_DEG * Math.PI / 180) - GAP_PAIR_LABEL_HALF_WIDTH_CM);
      labelX = this.roomOrigin.x + Math.max(-maxOff, Math.min(maxOff, labelX - this.roomOrigin.x));
      if (e.id === this.layout.coffeeTableId) {
        labelY = Math.max(labelY, this.floorWorldY + this.gapLabelHeightCm + GAP_PAIR_LABEL_CLEARANCE_CM);
      }
    }
    const pos = new vec3(labelX, labelY, labelZ);
    this.labelsUI.showFurnitureLabel(e.id, SonarRoomState.formatMeters(dist), pos, this.pulse.outlineSec);
  }

  // ---------------------------------------------------------------- armchair events

  private dragHintPos(p: vec3): vec3 {
    const a = this.armchair.getAabb();
    return new vec3(p.x, a.max.y + this.labelLiftCm, p.z);
  }

  private onHoverChanged(h: boolean): void {
    this.hovered = h;
    if (h) {
      this.labelsUI.showDragHint(this.dragHintPos(this.armchair.getPosition()));
    } else if (!this.armchair.isDragging) {
      this.labelsUI.hideDragHint();
    }
  }

  private markStale(): void {
    if (this.state.markStale()) {
      this.labelsUI.setGapLabelStale(true, STALE_TEXT);
    }
  }

  private onDragStart(p: vec3): void {
    const l = worldToLocal(this.roomOrigin, p);
    print(LOG_TAG + " DRAG start " + l.x.toFixed(1) + "," + l.z.toFixed(1));
    this.markStale();
    this.labelsUI.showDragHint(this.dragHintPos(p));
  }

  private onDragMove(p: vec3): void {
    this.markStale();
    if (this.hovered || this.armchair.isDragging) {
      this.labelsUI.setDragHintPosition(this.dragHintPos(p));
    }
  }

  private onDragEnd(p: vec3): void {
    const l = worldToLocal(this.roomOrigin, p);
    print(LOG_TAG + " DRAG end " + l.x.toFixed(1) + "," + l.z.toFixed(1));
    if (!this.hovered) {
      this.labelsUI.hideDragHint();
    }
  }

  // ---------------------------------------------------------------- debug

  private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
    const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
    if (c) c.debugDrawEnabled = enable;
    const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
    if (b) b.debugDrawEnabled = enable;
    for (let i = 0; i < obj.getChildrenCount(); i++) {
      this.setColliderDebugAll(obj.getChild(i), enable);
    }
  }
}
