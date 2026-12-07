// SonarRoomLabelsUI.ts
// Passive, world-locked text labels for the Sonar Room experience.
// View state only: no gameplay logic, no input handling, no events.
//
// UI contract (plan.ui_api) — implemented exactly:
//   setPingHintVisible, showGapLabel, setGapLabelStale, hideGapLabel, getGapLabelText,
//   isGapLabelDimmed, showFurnitureLabel, hideAllFurnitureLabels, showRingLabels,
//   areRingLabelsVisible, showDragHint, setDragHintPosition, hideDragHint
//
// Design notes:
//   * Raw Text components, not UIKit widgets: these are single free-floating labels with
//     no panel, backing, or control, which UIKit 4.0 has no standalone component for.
//   * Additive display: light colours only, no dark backing / outline / drop shadow.
//   * Every visible label is billboarded to the camera each frame.
//   * Roots are scene-authored (UI/PingHint, UI/GapLabel, UI/DragHint,
//     UI/FurnitureDistanceLabels, UI/RingLabels). They are resolved from @inputs, or by
//     name when an input is not wired. Each label host's Text is taken from the host
//     (or its first Text child); if the authored host carries no Text, one is attached
//     to that host. Pool slots (6 furniture, 3 ring) are reused children of the pool root.

const FADE_OUT_SEC = 0.5

interface LabelSlot {
  obj: SceneObject
  text: Text
  id: string
  visible: boolean
  hideAt: number // getTime() at which the label is fully hidden; -1 = persistent
  shownAt: number
  baseAlpha: number // 1 normally, dimmedAlpha when dimmed
  color: vec4
}

@component
export class SonarRoomLabelsUI extends BaseScriptComponent {
  @ui.group_start("Scene roots (optional; resolved by name when unset)")
  @input
  @allowUndefined
  pingHintRoot: SceneObject

  @input
  @allowUndefined
  gapLabelRoot: SceneObject

  @input
  @allowUndefined
  dragHintRoot: SceneObject

  @input
  @allowUndefined
  furnitureLabelsRoot: SceneObject

  @input
  @allowUndefined
  ringLabelsRoot: SceneObject

  @input
  @allowUndefined
  @hint("Camera SceneObject the labels billboard towards. Found automatically when unset.")
  cameraObject: SceneObject
  @ui.group_end
  @ui.group_start("Style")
  @input
  @widget(new ColorWidget())
  tightColor: vec4 = new vec4(1.0, 0.69, 0.125, 1) // #FFB020

  @input
  @widget(new ColorWidget())
  clearColor: vec4 = new vec4(0.18, 0.9, 0.84, 1) // #2EE6D6

  @input
  @widget(new ColorWidget())
  textColor: vec4 = new vec4(0.95, 0.965, 0.973, 1) // #F2F6F8

  @input
  @widget(new SliderWidget(0.1, 1.0, 0.05))
  dimmedAlpha: number = 0.5

  @input
  @hint("Text font size for primary labels (gap, hints). Secondary labels use 75% of this.")
  labelSize: number = 64

  @input
  @hint("Uniform local scale applied to every label's Text object. At labelSize 64, a scale of 10 measures ~7 cm cap height (secondary ~5 cm), readable from 2-3 m.")
  labelWorldScale: number = 10

  @input
  @hint("Default gap-label text shown while stale when an empty staleText is passed")
  defaultStaleText: string = "Ping to re-check"
  @ui.group_end

  private pingHint: LabelSlot | null = null
  private gapLabel: LabelSlot | null = null
  private dragHint: LabelSlot | null = null
  private furnitureSlots: LabelSlot[] = []
  private ringSlots: LabelSlot[] = []
  private cameraTransform: Transform | null = null

  private gapText: string = ""
  private gapStale: boolean = false
  private ready: boolean = false

  private static readonly FURNITURE_POOL = 6
  private static readonly RING_POOL = 3
  private static readonly PING_HINT_SIZE_RATIO = 0.92
  private static readonly PING_HINT_TEXT = "Pinch\nto ping"

  onAwake(): void {
    this.setup()
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  // ------------------------------------------------------------------ public API

  setPingHintVisible(visible: boolean): void {
    if (!this.ensureReady() || !this.pingHint) return
    if (visible) {
      this.showSlot(this.pingHint, null, this.textColor, -1)
    } else {
      this.hideSlot(this.pingHint)
    }
  }

  showGapLabel(text: string, state: "tight" | "clear", worldPos: vec3): void {
    if (!this.ensureReady() || !this.gapLabel) return
    this.gapText = text
    this.gapStale = false
    const color = state === "tight" ? this.tightColor : this.clearColor
    this.gapLabel.text.text = text
    this.gapLabel.baseAlpha = 1
    this.showSlot(this.gapLabel, worldPos, color, -1)
  }

  setGapLabelStale(stale: boolean, staleText: string): void {
    if (!this.ensureReady() || !this.gapLabel) return
    this.gapStale = stale
    if (stale) {
      const t = staleText && staleText.length > 0 ? staleText : this.defaultStaleText
      this.gapLabel.text.text = t
      this.gapLabel.baseAlpha = this.dimmedAlpha
    } else {
      this.gapLabel.text.text = this.gapText
      this.gapLabel.baseAlpha = 1
    }
    this.applyAlpha(this.gapLabel, this.gapLabel.baseAlpha)
  }

  hideGapLabel(): void {
    if (!this.ensureReady() || !this.gapLabel) return
    this.gapStale = false
    this.hideSlot(this.gapLabel)
  }

  getGapLabelText(): string {
    if (!this.gapLabel || !this.gapLabel.visible) return ""
    return this.gapLabel.text.text
  }

  isGapLabelDimmed(): boolean {
    return !!this.gapLabel && this.gapLabel.visible && this.gapStale
  }

  showFurnitureLabel(id: string, text: string, worldPos: vec3, durationSec: number): void {
    if (!this.ensureReady() || this.furnitureSlots.length === 0) return
    let slot = this.furnitureSlots.find((s) => s.visible && s.id === id)
    if (!slot) slot = this.furnitureSlots.find((s) => !s.visible)
    if (!slot) {
      // Recycle the oldest visible slot.
      slot = this.furnitureSlots.reduce((a, b) => (a.shownAt <= b.shownAt ? a : b))
    }
    slot.id = id
    slot.text.text = text
    slot.baseAlpha = 1
    this.showSlot(slot, worldPos, this.textColor, durationSec)
  }

  hideAllFurnitureLabels(): void {
    for (const s of this.furnitureSlots) this.hideSlot(s)
  }

  showRingLabels(positions: vec3[], texts: string[], durationSec: number): void {
    if (!this.ensureReady()) return
    for (let i = 0; i < this.ringSlots.length; i++) {
      const slot = this.ringSlots[i]
      if (i < positions.length) {
        slot.text.text = i < texts.length ? texts[i] : ""
        slot.baseAlpha = 1
        this.showSlot(slot, positions[i], this.textColor, durationSec)
      } else {
        this.hideSlot(slot)
      }
    }
  }

  areRingLabelsVisible(): boolean {
    return this.ringSlots.some((s) => s.visible)
  }

  showDragHint(worldPos: vec3): void {
    if (!this.ensureReady() || !this.dragHint) return
    this.dragHint.baseAlpha = 1
    this.showSlot(this.dragHint, worldPos, this.textColor, -1)
  }

  setDragHintPosition(worldPos: vec3): void {
    if (!this.dragHint) return
    this.dragHint.obj.getTransform().setWorldPosition(worldPos)
  }

  hideDragHint(): void {
    if (!this.dragHint) return
    this.hideSlot(this.dragHint)
  }

  // Additive helpers (not in the declared ui_api; safe for scripts to use).

  /** True when the first-run ping hint is currently shown. */
  isPingHintVisible(): boolean {
    return !!this.pingHint && this.pingHint.visible
  }

  /** Number of furniture distance labels currently shown. */
  getVisibleFurnitureLabelCount(): number {
    return this.furnitureSlots.filter((s) => s.visible).length
  }

  /** World position of the visible distance label for furniture `id`, or null (tests). */
  getFurnitureLabelWorldPos(id: string): vec3 | null {
    const slot = this.furnitureSlots.find((s) => s.visible && s.id === id)
    return slot ? slot.obj.getTransform().getWorldPosition() : null
  }

  /** Hide every label managed by this module. */
  hideAll(): void {
    if (this.pingHint) this.hideSlot(this.pingHint)
    if (this.gapLabel) this.hideSlot(this.gapLabel)
    if (this.dragHint) this.hideSlot(this.dragHint)
    this.hideAllFurnitureLabels()
    for (const s of this.ringSlots) this.hideSlot(s)
  }

  // ------------------------------------------------------------------ setup

  private ensureReady(): boolean {
    if (!this.ready) this.setup()
    return this.ready
  }

  private setup(): void {
    if (this.ready) return
    const ping = this.pingHintRoot || this.findByName("PingHint")
    const gap = this.gapLabelRoot || this.findByName("GapLabel")
    const drag = this.dragHintRoot || this.findByName("DragHint")
    const furn = this.furnitureLabelsRoot || this.findByName("FurnitureDistanceLabels")
    const ring = this.ringLabelsRoot || this.findByName("RingLabels")

    const missing: string[] = []
    if (!ping) missing.push("UI/PingHint")
    if (!gap) missing.push("UI/GapLabel")
    if (!drag) missing.push("UI/DragHint")
    if (!furn) missing.push("UI/FurnitureDistanceLabels")
    if (!ring) missing.push("UI/RingLabels")
    if (missing.length > 0) {
      print("[SonarRoomLabelsUI] Missing scene roots: " + missing.join(", ") + ". Check scene wiring.")
    }

    const primary = this.labelSize > 0 ? this.labelSize : 64
    const secondary = Math.max(1, Math.round(primary * 0.75))

    // Ping hint is two lines (~6 cm cap, ~50 cm wide) so it sits beside the gap, not over it.
    const hint = Math.max(1, Math.round(primary * SonarRoomLabelsUI.PING_HINT_SIZE_RATIO))
    if (ping) {
      this.pingHint = this.makeSlot(ping, hint, SonarRoomLabelsUI.PING_HINT_TEXT)
      this.pingHint.text.text = SonarRoomLabelsUI.PING_HINT_TEXT
    }
    if (gap) this.gapLabel = this.makeSlot(gap, primary, "")
    if (drag) this.dragHint = this.makeSlot(drag, secondary, "Drag to move")
    if (furn) this.furnitureSlots = this.makePool(furn, "FurnitureLabel", SonarRoomLabelsUI.FURNITURE_POOL, secondary)
    if (ring) this.ringSlots = this.makePool(ring, "RingLabel", SonarRoomLabelsUI.RING_POOL, secondary)

    this.resolveCamera()

    // Initial view state: everything hidden; scripts decide what to show.
    const all: LabelSlot[] = []
    if (this.pingHint) all.push(this.pingHint)
    if (this.gapLabel) all.push(this.gapLabel)
    if (this.dragHint) all.push(this.dragHint)
    for (const s of this.furnitureSlots) all.push(s)
    for (const s of this.ringSlots) all.push(s)
    for (const s of all) this.hideSlot(s)

    this.ready = all.length > 0
    print(
      "[SonarRoomLabelsUI] ready=" +
        this.ready +
        " furniture=" +
        this.furnitureSlots.length +
        " rings=" +
        this.ringSlots.length +
        " camera=" +
        (this.cameraTransform ? "yes" : "no")
    )
  }

  private makeSlot(obj: SceneObject, size: number, defaultText: string): LabelSlot {
    const text = this.ensureText(obj, size, defaultText)
    return {
      obj: text.getSceneObject(),
      text,
      id: "",
      visible: false,
      hideAt: -1,
      shownAt: 0,
      baseAlpha: 1,
      color: this.textColor
    }
  }

  private makePool(root: SceneObject, prefix: string, count: number, size: number): LabelSlot[] {
    const slots: LabelSlot[] = []
    // Reuse authored children first (each child is one slot).
    const n = root.getChildrenCount()
    for (let i = 0; i < n && slots.length < count; i++) {
      slots.push(this.makeSlot(root.getChild(i), size, ""))
    }
    // Pooled, data-driven content: top up the pool with children of the authored root.
    for (let i = slots.length; i < count; i++) {
      const child = global.scene.createSceneObject(prefix + "_" + i)
      child.setParent(root)
      child.layer = root.layer
      slots.push(this.makeSlot(child, size, ""))
    }
    return slots
  }

  private ensureText(obj: SceneObject, size: number, defaultText: string): Text {
    let text = obj.getComponent("Component.Text") as Text
    if (!text) {
      for (let i = 0; i < obj.getChildrenCount() && !text; i++) {
        text = obj.getChild(i).getComponent("Component.Text") as Text
      }
    }
    if (!text) {
      text = obj.createComponent("Component.Text") as Text
      text.text = defaultText
    }
    text.size = size
    const k = this.labelWorldScale > 0 ? this.labelWorldScale : 1
    text.getSceneObject().getTransform().setLocalScale(new vec3(k, k, k))
    text.depthTest = true
    text.twoSided = false
    // Additive display: no dark backing, outline or drop shadow.
    text.outlineSettings.enabled = false
    text.dropshadowSettings.enabled = false
    text.backgroundSettings.enabled = false
    text.horizontalOverflow = HorizontalOverflow.Overflow
    text.verticalOverflow = VerticalOverflow.Overflow
    text.textFill.color = this.textColor
    return text
  }

  private resolveCamera(): void {
    if (this.cameraObject) {
      this.cameraTransform = this.cameraObject.getTransform()
      return
    }
    const rootCount = global.scene.getRootObjectsCount()
    for (let i = 0; i < rootCount; i++) {
      const found = this.findCamera(global.scene.getRootObject(i))
      if (found) {
        this.cameraTransform = found.getTransform()
        return
      }
    }
    print("[SonarRoomLabelsUI] No camera found; labels will not billboard.")
  }

  private findCamera(obj: SceneObject): SceneObject | null {
    const cam = obj.getComponent("Component.Camera") as Camera
    if (cam && cam.renderTarget && cam.type === Camera.Type.Perspective) return obj
    for (let i = 0; i < obj.getChildrenCount(); i++) {
      const r = this.findCamera(obj.getChild(i))
      if (r) return r
    }
    return null
  }

  private findByName(name: string): SceneObject | null {
    const rootCount = global.scene.getRootObjectsCount()
    for (let i = 0; i < rootCount; i++) {
      const r = this.findRecursive(global.scene.getRootObject(i), name)
      if (r) return r
    }
    return null
  }

  private findRecursive(obj: SceneObject, name: string): SceneObject | null {
    if (obj.name === name || obj.name === "UI/" + name) return obj
    for (let i = 0; i < obj.getChildrenCount(); i++) {
      const r = this.findRecursive(obj.getChild(i), name)
      if (r) return r
    }
    return null
  }

  // ------------------------------------------------------------------ view state

  private showSlot(slot: LabelSlot, worldPos: vec3 | null, color: vec4, durationSec: number): void {
    const now = getTime()
    slot.color = color
    slot.visible = true
    slot.shownAt = now
    slot.hideAt = durationSec > 0 ? now + durationSec : -1
    if (worldPos) slot.obj.getTransform().setWorldPosition(worldPos)
    slot.obj.enabled = true
    this.applyAlpha(slot, slot.baseAlpha)
    this.billboard(slot)
  }

  private hideSlot(slot: LabelSlot): void {
    slot.visible = false
    slot.hideAt = -1
    slot.id = ""
    slot.obj.enabled = false
  }

  private applyAlpha(slot: LabelSlot, alpha: number): void {
    const c = slot.color
    slot.text.textFill.color = new vec4(c.r, c.g, c.b, Math.max(0, Math.min(1, alpha)))
  }

  private billboard(slot: LabelSlot): void {
    if (!this.cameraTransform) return
    const t = slot.obj.getTransform()
    const toCam = this.cameraTransform.getWorldPosition().sub(t.getWorldPosition())
    if (toCam.lengthSquared < 1e-4) return
    t.setWorldRotation(quat.lookAt(toCam.normalize(), vec3.up()))
  }

  private onUpdate(): void {
    if (!this.ready) return
    const now = getTime()
    const tick = (slot: LabelSlot | null) => {
      if (!slot || !slot.visible) return
      if (slot.hideAt > 0) {
        const remaining = slot.hideAt - now
        if (remaining <= 0) {
          this.hideSlot(slot)
          return
        }
        if (remaining < FADE_OUT_SEC) {
          this.applyAlpha(slot, slot.baseAlpha * (remaining / FADE_OUT_SEC))
        }
      }
      this.billboard(slot)
    }
    tick(this.pingHint)
    tick(this.gapLabel)
    tick(this.dragHint)
    for (const s of this.furnitureSlots) tick(s)
    for (const s of this.ringSlots) tick(s)
  }
}
