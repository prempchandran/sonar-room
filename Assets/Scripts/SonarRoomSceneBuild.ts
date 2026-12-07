/**
 * SonarRoomSceneBuild.ts
 * Owns: placeholder box meshes, static box ColliderComponents and hidden outline
 * children under the AUTHORED Room/* and Furniture/* SceneObjects described by
 * SonarRoomLayout, plus the GapStrip floor-quad visual.
 * @inputs: roomRoot, furnitureRoot, gapStripObject, unlitMaterial, roomColor,
 *          furnitureColor, frameColor, outlineThicknessCm.
 * Must not: create the semantic roots, add Interactables, Text or UIKit, or
 *           call any other component from onAwake.
 */
import { RoomLayout, BoxSpec } from "./SonarRoomLayout";
import { LOG_TAG, RUNTIME_CHILD, COLORS, SurfaceHandle } from "./SonarRoomSceneContracts";
import { GapRegion } from "./SonarRoomGap";
import {
  buildBoxMesh,
  buildBoxEdgeMesh,
  buildFloorQuadMesh,
  buildVerticalQuadMesh,
  cloneUnlitMaterial,
  setMaterialColor,
  attachMeshVisual,
} from "./SonarRoomGeometry";

const GAP_STRIP_ALPHA = 0.45;
// Light curtain rising from the gap strip so the warning reads at eye level.
// Stacked bands fade upward (base alpha at the floor, ~0 at the top).
const CURTAIN_NAME = "GapCurtain";
const CURTAIN_HEIGHT_CM = 100;
const CURTAIN_BANDS = 10;
const CURTAIN_BASE_ALPHA = 0.45;

@component
export class SonarRoomSceneBuild extends BaseScriptComponent {
  @input roomRoot: SceneObject;
  @input furnitureRoot: SceneObject;
  @input gapStripObject: SceneObject;
  @input unlitMaterial: Material;
  @input @widget(new ColorWidget()) roomColor: vec4 = new vec4(0.72, 0.8, 0.9, 0.12);
  @input @widget(new ColorWidget()) furnitureColor: vec4 = new vec4(0.8, 0.86, 0.93, 0.22);
  @input @widget(new ColorWidget()) frameColor: vec4 = new vec4(0.85, 0.9, 0.95, 0.5);
  @input outlineThicknessCm: number = 1.5;

  private handles: SurfaceHandle[] = [];
  private built: boolean = false;
  private gapStripVisualObj: SceneObject | null = null;
  private gapStripMaterial: Material | null = null;
  private curtainObj: SceneObject | null = null;
  private curtainBands: SceneObject[] = [];
  private curtainMaterials: Material[] = [];

  onAwake(): void {
    if (!this.roomRoot) print(`${LOG_TAG} SceneBuild: missing @input roomRoot`);
    if (!this.furnitureRoot) print(`${LOG_TAG} SceneBuild: missing @input furnitureRoot`);
    if (!this.gapStripObject) print(`${LOG_TAG} SceneBuild: missing @input gapStripObject`);
    if (!this.unlitMaterial) print(`${LOG_TAG} SceneBuild: missing @input unlitMaterial`);
  }

  build(layout: RoomLayout): SurfaceHandle[] {
    if (this.built) {
      return this.handles;
    }
    this.built = true;
    if (!this.unlitMaterial) {
      print(`${LOG_TAG} SceneBuild: cannot build without unlitMaterial`);
      return this.handles;
    }
    let colliders = 0;
    for (let i = 0; i < layout.boxes.length; i++) {
      const spec: BoxSpec = layout.boxes[i];
      const root: SceneObject = spec.group === "Room" ? this.roomRoot : this.furnitureRoot;
      const obj: SceneObject | null = root ? this.findChild(root, spec.id) : null;
      if (!obj) {
        print(`${LOG_TAG} SceneBuild: ERROR authored object '${spec.group}/${spec.id}' not found - skipped`);
        continue;
      }
      obj.getTransform().setWorldPosition(spec.centerCm);
      const handle: SurfaceHandle = this.buildOne(spec, obj);
      if (spec.hasCollider && this.addCollider(obj, spec.sizeCm)) {
        colliders++;
      }
      this.handles.push(handle);
    }
    this.buildGapStrip();
    print(`${LOG_TAG} SCENE_BUILD boxes=${this.handles.length} colliders=${colliders}`);
    return this.handles;
  }

  getHandles(): SurfaceHandle[] {
    return this.handles;
  }

  getHandle(id: string): SurfaceHandle | null {
    for (let i = 0; i < this.handles.length; i++) {
      if (this.handles[i].spec.id === id) {
        return this.handles[i];
      }
    }
    return null;
  }

  showGapStrip(region: GapRegion, floorY: number, color: vec4): void {
    if (!this.gapStripObject || !this.gapStripVisualObj) {
      return;
    }
    const cx: number = (region.minX + region.maxX) / 2;
    const cz: number = (region.minZ + region.maxZ) / 2;
    this.gapStripObject.getTransform().setWorldPosition(new vec3(cx, floorY + 0.5, cz));
    const sx: number = Math.max(0.01, region.maxX - region.minX);
    const sz: number = Math.max(0.01, region.maxZ - region.minZ);
    this.gapStripVisualObj.getTransform().setLocalScale(new vec3(sx, 1, sz));
    if (this.gapStripMaterial) {
      setMaterialColor(this.gapStripMaterial, new vec4(color.x, color.y, color.z, GAP_STRIP_ALPHA));
    }
    this.gapStripVisualObj.enabled = true;
    this.showCurtain(sx, color);
  }

  hideGapStrip(): void {
    if (this.gapStripVisualObj) {
      this.gapStripVisualObj.enabled = false;
    }
    if (this.curtainObj) {
      this.curtainObj.enabled = false;
    }
  }

  isGapStripVisible(): boolean {
    return this.gapStripVisualObj !== null && this.gapStripVisualObj.enabled;
  }

  isGapCurtainVisible(): boolean {
    return this.curtainObj !== null && this.curtainObj.enabled;
  }

  /** Current curtain colour (bottom band, full alpha) for tests; null when not built. */
  getGapCurtainColor(): vec4 | null {
    if (this.curtainMaterials.length === 0) {
      return null;
    }
    return this.curtainMaterials[0].mainPass.baseColor;
  }

  private showCurtain(widthCm: number, color: vec4): void {
    if (!this.curtainObj) {
      return;
    }
    const bandH: number = CURTAIN_HEIGHT_CM / CURTAIN_BANDS;
    for (let i = 0; i < this.curtainBands.length; i++) {
      const t: number = i / CURTAIN_BANDS;
      const alpha: number = CURTAIN_BASE_ALPHA * Math.pow(1 - t, 1.6);
      const band: SceneObject = this.curtainBands[i];
      band.getTransform().setLocalPosition(new vec3(0, i * bandH, 0));
      band.getTransform().setLocalScale(new vec3(widthCm, bandH, 1));
      setMaterialColor(this.curtainMaterials[i], new vec4(color.x, color.y, color.z, alpha));
    }
    this.curtainObj.enabled = true;
  }

  private buildOne(spec: BoxSpec, obj: SceneObject): SurfaceHandle {
    const handle: SurfaceHandle = {
      spec: spec,
      sceneObject: obj,
      faceVisual: null,
      faceMaterial: null,
      baseFaceColor: this.frameColor,
      pulseOutlineObject: null,
      pulseOutlineMaterial: null,
      hoverOutlineObject: null,
      hoverOutlineMaterial: null,
    };
    if (spec.hasFaces) {
      const faceColor: vec4 = spec.kind === "furniture" ? this.furnitureColor : this.roomColor;
      const faceMat: Material = cloneUnlitMaterial(this.unlitMaterial, faceColor);
      const face = attachMeshVisual(obj, RUNTIME_CHILD.visual, buildBoxMesh(spec.sizeCm), faceMat);
      handle.faceVisual = face.visual;
      handle.faceMaterial = faceMat;
      handle.baseFaceColor = faceColor;
    }
    if (spec.pulseOutline) {
      const pulseMat: Material = cloneUnlitMaterial(this.unlitMaterial, COLORS.teal);
      const pulse = attachMeshVisual(
        obj,
        RUNTIME_CHILD.pulseOutline,
        buildBoxEdgeMesh(spec.sizeCm, this.outlineThicknessCm),
        pulseMat
      );
      pulse.obj.enabled = false;
      handle.pulseOutlineObject = pulse.obj;
      handle.pulseOutlineMaterial = pulseMat;
    }
    if (spec.draggable) {
      const sw: vec4 = COLORS.softWhite;
      const hoverMat: Material = cloneUnlitMaterial(this.unlitMaterial, new vec4(sw.x, sw.y, sw.z, 0.9));
      const hoverSize: vec3 = spec.sizeCm.add(new vec3(2, 2, 2));
      const hover = attachMeshVisual(
        obj,
        RUNTIME_CHILD.hoverOutline,
        buildBoxEdgeMesh(hoverSize, this.outlineThicknessCm * 1.3),
        hoverMat
      );
      hover.obj.enabled = false;
      handle.hoverOutlineObject = hover.obj;
      handle.hoverOutlineMaterial = hoverMat;
    }
    if (spec.kind === "door" || spec.kind === "window") {
      const frameMat: Material = cloneUnlitMaterial(this.unlitMaterial, this.frameColor);
      const frame = attachMeshVisual(
        obj,
        RUNTIME_CHILD.frame,
        buildBoxEdgeMesh(spec.sizeCm, this.outlineThicknessCm),
        frameMat
      );
      frame.obj.enabled = true;
    }
    return handle;
  }

  private addCollider(obj: SceneObject, sizeCm: vec3): boolean {
    const collider = obj.createComponent("Physics.ColliderComponent") as ColliderComponent;
    if (!collider) {
      print(`${LOG_TAG} SceneBuild: failed to create collider on ${obj.name}`);
      return false;
    }
    const shape = Shape.createBoxShape();
    shape.size = sizeCm;
    const anyCollider = collider as any;
    if ("fitVisual" in anyCollider) {
      anyCollider.fitVisual = false;
    }
    collider.shape = shape;
    if ("debugDrawEnabled" in anyCollider) {
      anyCollider.debugDrawEnabled = false;
    }
    return true;
  }

  private buildGapStrip(): void {
    if (!this.gapStripObject || this.gapStripVisualObj) {
      return;
    }
    const a: vec4 = COLORS.amber;
    const mat: Material = cloneUnlitMaterial(this.unlitMaterial, new vec4(a.x, a.y, a.z, GAP_STRIP_ALPHA));
    const strip = attachMeshVisual(this.gapStripObject, RUNTIME_CHILD.gapStripVisual, buildFloorQuadMesh(), mat);
    strip.obj.enabled = false;
    this.gapStripVisualObj = strip.obj;
    this.gapStripMaterial = mat;

    const curtain: SceneObject = global.scene.createSceneObject(CURTAIN_NAME);
    curtain.setParent(this.gapStripObject);
    curtain.layer = this.gapStripObject.layer;
    curtain.getTransform().setLocalPosition(vec3.zero());
    const bandMesh: RenderMesh = buildVerticalQuadMesh();
    for (let i = 0; i < CURTAIN_BANDS; i++) {
      const bandMat: Material = cloneUnlitMaterial(this.unlitMaterial, new vec4(a.x, a.y, a.z, 0));
      const band = attachMeshVisual(curtain, CURTAIN_NAME + "Band_" + i, bandMesh, bandMat);
      this.curtainBands.push(band.obj);
      this.curtainMaterials.push(bandMat);
    }
    curtain.enabled = false;
    this.curtainObj = curtain;
  }

  private findChild(root: SceneObject, name: string): SceneObject | null {
    const count: number = root.getChildrenCount();
    for (let i = 0; i < count; i++) {
      const c: SceneObject = root.getChild(i);
      if (c.name === name) {
        return c;
      }
    }
    for (let i = 0; i < count; i++) {
      const found: SceneObject | null = this.findChild(root.getChild(i), name);
      if (found) {
        return found;
      }
    }
    return null;
  }
}
