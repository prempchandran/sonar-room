// SonarRoomLeafHelpers.ts - shared helpers for the Sonar Room LEAF scenarios (test-only, not a component).
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {SonarRoomMain} from "../Scripts/SonarRoomMain"

export const TEAL = new vec3(0.18, 0.902, 0.839)
export const AMBER = new vec3(1.0, 0.69, 0.125)
export const COOLDOWN_SAFE_MS = 650

export function log(msg: string): void {
  print("[SonarRoomLEAF] " + msg)
}

/** Waits until SonarRoomMain on SonarRoomRoot has finished OnStart, then returns it. */
export async function getMain(): Promise<SonarRoomMain> {
  let main: SonarRoomMain | null = null
  await waitUntil(
    () => {
      const root = findSceneObjectByName("SonarRoomRoot")
      if (!root) return false
      main = root.getComponent(SonarRoomMain.getTypeName()) as SonarRoomMain
      return !!main && main.isStarted
    },
    8000,
    () => "SonarRoomMain never reported isStarted",
  )
  return main as SonarRoomMain
}

export function getInteractable(name: string): Interactable {
  const ia = findInteractableByName(name)
  if (!ia) {
    throw new Error(`Interactable on "${name}" not found`)
  }
  return ia
}

/** Finds the Text on an object or its first Text child. */
export function findText(obj: SceneObject): Text | null {
  const t = obj.getComponent("Component.Text") as Text
  if (t) return t
  for (let i = 0; i < obj.getChildrenCount(); i++) {
    const c = obj.getChild(i).getComponent("Component.Text") as Text
    if (c) return c
  }
  return null
}

export function textOf(name: string): Text {
  const obj = findSceneObjectByName(name)
  if (!obj) throw new Error(`SceneObject "${name}" not found`)
  const t = findText(obj)
  if (!t) throw new Error(`No Text on "${name}"`)
  return t
}

/** Visible = the label's Text SceneObject is enabled in hierarchy. */
export function textVisible(t: Text): boolean {
  return t.getSceneObject().isEnabledInHierarchy
}

export function rgbClose(c: vec4, target: vec3, tol: number = 0.03): boolean {
  return Math.abs(c.x - target.x) < tol && Math.abs(c.y - target.y) < tol && Math.abs(c.z - target.z) < tol
}

export function fmt4(c: vec4): string {
  return `(${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)},${c.w.toFixed(3)})`
}

export function fmt3(v: vec3): string {
  return `(${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)})`
}

export function materialColorOf(objName: string): vec4 {
  const obj = findSceneObjectByName(objName)
  if (!obj) throw new Error(`SceneObject "${objName}" not found`)
  const rmv = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
  if (!rmv || !rmv.mainMaterial) throw new Error(`No RenderMeshVisual/material on "${objName}"`)
  return rmv.mainMaterial.mainPass.baseColor as vec4
}

export function expectClose(actual: number, expected: number, tol: number, what: string): void {
  if (Math.abs(actual - expected) > tol) {
    throw new Error(`${what}: expected ${expected} +/- ${tol}, got ${actual.toFixed(2)}`)
  }
}

export function expectTrue(cond: boolean, what: string): void {
  if (!cond) throw new Error(`Assertion failed: ${what}`)
  expect(cond).toBe(true)
}

/** Screen-space position of a world point on the given camera, and whether it's in front. */
export function projectToScreen(cameraObj: SceneObject, world: vec3): {screen: vec2; inFront: boolean} {
  const cam = cameraObj.getComponent("Component.Camera") as Camera
  const t = cameraObj.getTransform()
  const toP = world.sub(t.getWorldPosition())
  const inFront = toP.dot(t.back) > 0
  const screen = cam.worldSpaceToScreenSpace(world)
  return {screen, inFront}
}

export function inView(p: {screen: vec2; inFront: boolean}): boolean {
  return p.inFront && p.screen.x >= 0 && p.screen.x <= 1 && p.screen.y >= 0 && p.screen.y <= 1
}

/** Expected gap label for an armchair centred at room-local x (table min x = 30, armchair half width 42.5). */
export function expectedGapForArmchairX(x: number): {cm: number; state: string; text: string} {
  const raw = Math.max(0, 30 - (x + 42.5))
  const cm = Math.round(raw / 5) * 5
  const state = cm >= 80 ? "clear" : "tight"
  const text = state === "clear" ? `${cm} cm, clear` : `${cm} cm, too tight`
  return {cm, state, text}
}

export async function waitCooldown(): Promise<void> {
  await sleep(COOLDOWN_SAFE_MS)
}
