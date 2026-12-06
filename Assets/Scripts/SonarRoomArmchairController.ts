import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { SonarEvent, LOG_TAG, SurfaceHandle } from "./SonarRoomSceneContracts";
import { Aabb, boxToAabb } from "./SonarRoomLayout";
import { Obstacle, MoveResult, resolveArmchairMove } from "./SonarRoomGap";
import { setMaterialColor } from "./SonarRoomGeometry";

/** Drags the armchair on the floor plane (X/Z only), blocked by walls and other furniture. */
@component
export class SonarRoomArmchairController extends BaseScriptComponent {
  @input
  @widget(new ColorWidget())
  hoverOutlineColor: vec4 = new vec4(0.949, 0.965, 0.973, 0.9);

  @input
  maxRayDistanceCm: number = 1500;

  readonly onHoverChanged = new SonarEvent<boolean>();
  readonly onDragStart = new SonarEvent<vec3>();
  readonly onDragMove = new SonarEvent<vec3>();
  readonly onDragEnd = new SonarEvent<vec3>();
  readonly onBlocked = new SonarEvent<string>();

  private handle: SurfaceHandle | null = null;
  private obstacles: Obstacle[] = [];
  private roomInner: Aabb | null = null;
  private size: vec3 = vec3.one();
  private halfSize: vec3 = vec3.one().uniformScale(0.5);
  private interactable: Interactable | null = null;
  private dragging: boolean = false;
  private hovered: boolean = false;
  private planeY: number = 0;
  private grabOffsetX: number = 0;
  private grabOffsetZ: number = 0;
  private lastBlocker: string | null = null;

  onAwake(): void {
    // Nothing cross-component here; Main calls init() from its OnStart after SceneBuild.build().
  }

  get isDragging(): boolean {
    return this.dragging;
  }

  get isHovered(): boolean {
    return this.hovered;
  }

  init(handle: SurfaceHandle, obstacles: Obstacle[], roomInner: Aabb): void {
    if (this.handle !== null) {
      return;
    }
    this.handle = handle;
    this.obstacles = obstacles.filter((o: Obstacle) => o.id !== handle.spec.id);
    this.roomInner = roomInner;
    this.size = handle.spec.sizeCm;
    this.halfSize = this.size.uniformScale(0.5);
    if (handle.hoverOutlineObject) {
      handle.hoverOutlineObject.enabled = false;
    }
    const obj: SceneObject = handle.sceneObject;
    let ia = obj.getComponent(Interactable.getTypeName()) as Interactable;
    if (!ia) {
      ia = obj.createComponent(Interactable.getTypeName()) as Interactable;
    }
    ia.keepHoverOnTrigger = true;
    this.interactable = ia;
    ia.onHoverEnter.add((_e: InteractorEvent) => this.handleHoverEnter());
    ia.onHoverExit.add((_e: InteractorEvent) => this.handleHoverExit());
    ia.onTriggerStart.add((e: InteractorEvent) => this.handleTriggerStart(e));
    ia.onTriggerUpdate.add((e: InteractorEvent) => this.handleTriggerUpdate(e));
    ia.onTriggerEnd.add((_e: InteractorEvent) => this.handleTriggerEnd());
    ia.onTriggerEndOutside.add((_e: InteractorEvent) => this.handleTriggerEnd());
    ia.onTriggerCanceled.add((_e: InteractorEvent) => this.handleTriggerEnd());
  }

  getPosition(): vec3 {
    const obj: SceneObject = this.handle ? this.handle.sceneObject : this.getSceneObject();
    return obj.getTransform().getWorldPosition();
  }

  getAabb(): Aabb {
    return boxToAabb(this.getPosition(), this.size);
  }

  moveTo(x: number, z: number): vec3 {
    const cur: vec3 = this.getPosition();
    if (!this.handle || !this.roomInner) {
      return cur;
    }
    const desired: vec3 = new vec3(x, cur.y, z);
    const res: MoveResult = resolveArmchairMove(cur, desired, this.halfSize, this.obstacles, this.roomInner);
    const pos: vec3 = new vec3(res.pos.x, cur.y, res.pos.z);
    this.handle.sceneObject.getTransform().setWorldPosition(pos);
    this.onDragMove.invoke(pos);
    if (res.blockedBy !== this.lastBlocker) {
      this.lastBlocker = res.blockedBy;
      if (res.blockedBy !== null) {
        this.onBlocked.invoke(res.blockedBy);
      }
    }
    return pos;
  }

  private setOutline(on: boolean): void {
    if (!this.handle || !this.handle.hoverOutlineObject) {
      return;
    }
    if (on && this.handle.hoverOutlineMaterial) {
      setMaterialColor(this.handle.hoverOutlineMaterial, this.hoverOutlineColor);
    }
    this.handle.hoverOutlineObject.enabled = on;
  }

  private handleHoverEnter(): void {
    this.hovered = true;
    this.setOutline(true);
    this.onHoverChanged.invoke(true);
  }

  private handleHoverExit(): void {
    this.hovered = false;
    if (!this.dragging) {
      this.setOutline(false);
    }
    this.onHoverChanged.invoke(false);
  }

  /** Intersects the interactor ray with the horizontal plane y = planeY. */
  private intersect(e: InteractorEvent): vec3 | null {
    const it = e.interactor;
    if (!it || !it.startPoint || !it.direction) {
      return null;
    }
    const o: vec3 = it.startPoint;
    const d: vec3 = it.direction;
    if (Math.abs(d.y) < 1e-3) {
      return null;
    }
    const t: number = (this.planeY - o.y) / d.y;
    if (t <= 0 || t > this.maxRayDistanceCm) {
      return null;
    }
    return new vec3(o.x + d.x * t, this.planeY, o.z + d.z * t);
  }

  private handleTriggerStart(e: InteractorEvent): void {
    if (!this.handle || this.dragging) {
      return;
    }
    const cur: vec3 = this.getPosition();
    const hitPos: vec3 | null = e.interactor ? e.interactor.targetHitPosition : null;
    this.planeY = hitPos ? hitPos.y : cur.y;
    const hit: vec3 | null = this.intersect(e);
    if (hit) {
      this.grabOffsetX = cur.x - hit.x;
      this.grabOffsetZ = cur.z - hit.z;
    } else if (hitPos) {
      this.grabOffsetX = 0;
      this.grabOffsetZ = 0;
    } else {
      return;
    }
    this.dragging = true;
    this.lastBlocker = null;
    this.setOutline(true);
    this.onDragStart.invoke(cur);
    print(`${LOG_TAG} armchair grab`);
  }

  private handleTriggerUpdate(e: InteractorEvent): void {
    if (!this.dragging) {
      return;
    }
    const hit: vec3 | null = this.intersect(e);
    if (!hit) {
      return;
    }
    this.moveTo(hit.x + this.grabOffsetX, hit.z + this.grabOffsetZ);
  }

  private handleTriggerEnd(): void {
    if (!this.dragging) {
      return;
    }
    this.dragging = false;
    if (!this.hovered) {
      this.setOutline(false);
    }
    this.onDragEnd.invoke(this.getPosition());
  }
}
