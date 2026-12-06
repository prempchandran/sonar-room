/**
 * SonarRoomPulseController.ts
 * Owns: one sonar pulse at a time - the expanding teal wavefront, the fixed
 * distance rings, per-surface face glow on arrival, and furniture pulse
 * outlines (+ onFurnitureReached). Main calls init()/fire() from OnStart or later.
 * Must not: touch other components in onAwake, set scale on collider objects,
 * or use black / dark colours (additive display).
 */
import { SonarEvent, LOG_TAG, SurfaceHandle, FurnitureReachedEvent } from "./SonarRoomSceneContracts";
import { Aabb, boxToAabb } from "./SonarRoomLayout";
import { horizontalDistanceToBoxCm } from "./SonarRoomGap";
import { buildRingsMesh, cloneUnlitMaterial, setMaterialColor, lerpColor, withAlpha, attachMeshVisual } from "./SonarRoomGeometry";

interface MeshSlot {
  name: string;
  obj: SceneObject | null;
  visual: RenderMeshVisual | null;
  mat: Material | null;
}

@component
export class SonarRoomPulseController extends BaseScriptComponent {
  @input ringsRoot: SceneObject;
  @input unlitMaterial: Material;
  @input waveSpeedCmPerSec: number = 400;
  @input surfaceGlowSec: number = 1.5;
  @input ringsDurationSec: number = 4;
  @input outlineSec: number = 6;
  @input @widget(new ColorWidget()) pulseColor: vec4 = new vec4(0.18, 0.902, 0.839, 1.0);
  @input ringSpacingCm: number = 50;
  @input ringMaxCm: number = 300;
  @input ringLineWidthCm: number = 2;
  @input wavefrontWidthCm: number = 6;
  @input fadeSec: number = 1.0;

  readonly onFurnitureReached = new SonarEvent<FurnitureReachedEvent>();
  readonly onPulseComplete = new SonarEvent<number>();

  private inited: boolean = false;
  private handles: SurfaceHandle[] = [];
  private roomInner: Aabb | null = null;
  private wave: MeshSlot = { name: "Wavefront", obj: null, visual: null, mat: null };
  private rings: MeshSlot = { name: "DistanceRings", obj: null, visual: null, mat: null };

  private running: boolean = false;
  private fireTime: number = 0;
  private origin: vec3 = vec3.zero();
  private maxDistCm: number = 0;
  private pulseCount: number = 0;
  private waveOn: boolean = false;
  private ringsOn: boolean = false;
  private arrival: number[] = [];
  private glowState: number[] = []; // 0 = waiting, 1 = glowing, 2 = done
  private outlineState: number[] = []; // 0 = waiting, 1 = shown, 2 = done

  onAwake(): void {
    if (!this.ringsRoot || !this.unlitMaterial) {
      print(`${LOG_TAG} PulseController: ringsRoot or unlitMaterial input missing`);
    }
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  get ringsVisible(): boolean { return this.ringsOn; }

  get waveActive(): boolean { return this.waveOn; }

  get pulseIndex(): number { return this.pulseCount; }

  init(handles: SurfaceHandle[], roomInner: Aabb): void {
    this.handles = handles;
    this.roomInner = roomInner;
    if (this.inited) {
      return;
    }
    this.inited = true;
    if (!this.ringsRoot || !this.unlitMaterial) {
      print(`${LOG_TAG} PulseController.init: missing ringsRoot or unlitMaterial`);
      return;
    }
    this.wave.mat = cloneUnlitMaterial(this.unlitMaterial, withAlpha(this.pulseColor, 0.9));
    this.rings.mat = cloneUnlitMaterial(this.unlitMaterial, withAlpha(this.pulseColor, 0.85));
    // Meshes are built lazily on first fire; objects are created then.
  }

  fire(originFloor: vec3): void {
    if (!this.inited || !this.roomInner || !this.ringsRoot) {
      print(`${LOG_TAG} PulseController.fire called before init`);
      return;
    }
    this.cancelRunning();
    this.origin = originFloor;
    this.ringsRoot.getTransform().setWorldPosition(originFloor);

    const radii: number[] = [];
    const spacing: number = Math.max(1, this.ringSpacingCm);
    for (let r = spacing; r <= this.ringMaxCm + 0.001; r += spacing) {
      radii.push(r);
    }
    const ringMesh: RenderMesh | null = this.buildMesh(radii, this.ringLineWidthCm, 128);
    this.ringsOn = this.applyMesh(this.rings, ringMesh);
    if (this.rings.mat) {
      setMaterialColor(this.rings.mat, withAlpha(this.pulseColor, 0.85));
    }

    const ri: Aabb = this.roomInner;
    const dx: number = Math.max(Math.abs(ri.min.x - originFloor.x), Math.abs(ri.max.x - originFloor.x));
    const dz: number = Math.max(Math.abs(ri.min.z - originFloor.z), Math.abs(ri.max.z - originFloor.z));
    this.maxDistCm = Math.sqrt(dx * dx + dz * dz); // farthest of the 4 room corners

    const speed: number = Math.max(1, this.waveSpeedCmPerSec);
    this.arrival = [];
    this.glowState = [];
    this.outlineState = [];
    for (let i = 0; i < this.handles.length; i++) {
      const h: SurfaceHandle = this.handles[i];
      const pos: vec3 = h.sceneObject.getTransform().getWorldPosition();
      const d: number = horizontalDistanceToBoxCm(originFloor, boxToAabb(pos, h.spec.sizeCm));
      this.arrival.push(d / speed);
      this.glowState.push(0);
      this.outlineState.push(0);
    }

    this.fireTime = getTime();
    this.pulseCount++;
    this.waveOn = true;
    this.running = true;
    print(`${LOG_TAG} PULSE fire #${this.pulseCount} origin ${originFloor.x.toFixed(1)},${originFloor.z.toFixed(1)}`);
  }

  private cancelRunning(): void {
    for (let i = 0; i < this.handles.length; i++) {
      const h: SurfaceHandle = this.handles[i];
      if (h.faceMaterial) {
        setMaterialColor(h.faceMaterial, h.baseFaceColor);
      }
      if (h.pulseOutlineObject) {
        h.pulseOutlineObject.enabled = false;
      }
    }
    this.setSlotEnabled(this.wave, false);
    this.setSlotEnabled(this.rings, false);
    this.waveOn = false;
    this.ringsOn = false;
    this.running = false;
  }

  private buildMesh(radii: number[], width: number, segments: number): RenderMesh | null {
    const ri: Aabb = this.roomInner as Aabb;
    return buildRingsMesh(radii, width, segments, this.origin, ri.min.x, ri.max.x, ri.min.z, ri.max.z);
  }

  /** Assigns mesh to the slot (creating the object lazily). Returns whether it is enabled. */
  private applyMesh(slot: MeshSlot, mesh: RenderMesh | null): boolean {
    if (!mesh || !slot.mat) {
      this.setSlotEnabled(slot, false);
      return false;
    }
    if (!slot.visual) {
      const made = attachMeshVisual(this.ringsRoot, slot.name, mesh, slot.mat);
      slot.obj = made.obj;
      slot.visual = made.visual;
    } else {
      slot.visual.mesh = mesh;
    }
    this.setSlotEnabled(slot, true);
    return true;
  }

  private setSlotEnabled(slot: MeshSlot, on: boolean): void {
    if (slot.obj && slot.obj.enabled !== on) {
      slot.obj.enabled = on;
    }
  }

  private onUpdate(): void {
    if (!this.running) {
      return;
    }
    const t: number = getTime() - this.fireTime;
    let busy: boolean = false;

    if (this.waveOn) {
      const radius: number = t * this.waveSpeedCmPerSec;
      if (radius > this.maxDistCm) {
        this.waveOn = false;
        this.setSlotEnabled(this.wave, false);
        this.onPulseComplete.invoke(this.pulseCount);
      } else {
        busy = true;
        const k: number = this.maxDistCm > 0 ? radius / this.maxDistCm : 1;
        if (this.wave.mat) {
          setMaterialColor(this.wave.mat, withAlpha(this.pulseColor, 0.9 + (0.3 - 0.9) * k));
        }
        this.applyMesh(this.wave, this.buildMesh([Math.max(0.5, radius)], this.wavefrontWidthCm, 96));
      }
    }

    if (this.ringsOn) {
      if (t >= this.ringsDurationSec) {
        this.ringsOn = false;
        this.setSlotEnabled(this.rings, false);
      } else {
        busy = true;
        const fadeStart: number = this.ringsDurationSec - this.fadeSec;
        if (t > fadeStart && this.rings.mat) {
          const a: number = 0.85 * (1 - (t - fadeStart) / Math.max(0.001, this.fadeSec));
          setMaterialColor(this.rings.mat, withAlpha(this.pulseColor, Math.max(0, a)));
        }
      }
    }

    for (let i = 0; i < this.handles.length; i++) {
      const h: SurfaceHandle = this.handles[i];
      const arr: number = this.arrival[i];
      if (h.faceMaterial && h.spec.kind !== "floor" && this.glowState[i] !== 2) {
        busy = true;
        if (t >= arr + this.surfaceGlowSec) {
          setMaterialColor(h.faceMaterial, h.baseFaceColor);
          this.glowState[i] = 2;
        } else if (t >= arr) {
          const k: number = 1 - (t - arr) / Math.max(0.001, this.surfaceGlowSec);
          setMaterialColor(h.faceMaterial, lerpColor(h.baseFaceColor, withAlpha(this.pulseColor, 0.5), k));
          this.glowState[i] = 1;
        }
      }
      if (h.spec.pulseOutline && this.outlineState[i] !== 2) {
        busy = true;
        if (this.outlineState[i] === 0 && t >= arr) {
          this.outlineState[i] = 1;
          if (h.pulseOutlineMaterial) {
            setMaterialColor(h.pulseOutlineMaterial, withAlpha(this.pulseColor, 1));
          }
          if (h.pulseOutlineObject) {
            h.pulseOutlineObject.enabled = true;
          }
          this.onFurnitureReached.invoke({ id: h.spec.id, horizontalDistanceCm: arr * this.waveSpeedCmPerSec });
        }
        if (this.outlineState[i] === 1) {
          const since: number = t - arr;
          if (since >= this.outlineSec) {
            if (h.pulseOutlineObject) {
              h.pulseOutlineObject.enabled = false;
            }
            this.outlineState[i] = 2;
          } else if (since > this.outlineSec - this.fadeSec && h.pulseOutlineMaterial) {
            const a: number = 1 - (since - (this.outlineSec - this.fadeSec)) / Math.max(0.001, this.fadeSec);
            setMaterialColor(h.pulseOutlineMaterial, withAlpha(this.pulseColor, Math.max(0, a)));
          }
        }
      }
    }

    if (!busy && !this.waveOn && !this.ringsOn) {
      this.running = false;
    }
  }
}
