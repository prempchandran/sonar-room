/**
 * SonarRoomLayout.ts
 * Owns: the single source of truth for the sample living room - room extents
 * and every box {id, centre, size, flags} at the design brief's real sizes.
 * Authored in ROOM-LOCAL cm (origin = the wearer's start point on the floor,
 * heading -Z; door wall 50 cm behind, armchair/table gap 250 cm ahead) and
 * emitted in WORLD cm by adding the runtime anchor `origin` (translation only).
 * @inputs: none (plain TS module).
 * Must not: touch the scene or any component.
 */

export type SurfaceKind = "floor" | "ceiling" | "wall" | "door" | "window" | "furniture";

export interface Aabb {
  min: vec3;
  max: vec3;
}

export interface BoxSpec {
  /** Equals the authored SceneObject name (e.g. "Armchair"). */
  id: string;
  group: "Room" | "Furniture";
  kind: SurfaceKind;
  centerCm: vec3;
  sizeCm: vec3;
  /** Only the armchair. */
  draggable: boolean;
  /** Pinching this surface fires a ping (everything with a collider except the armchair). */
  pingable: boolean;
  hasCollider: boolean;
  /** Filled faces (false for outline-only door / window frames). */
  hasFaces: boolean;
  /** Gets a teal outline + distance label when the pulse arrives (furniture). */
  pulseOutline: boolean;
}

export interface RoomLayout {
  /** World position of room-local (0,0,0): wearer's start point projected to the floor. */
  origin: vec3;
  /** World Y of the floor's top face (== origin.y). */
  floorY: number;
  heightCm: number;
  /** Inner walkable volume (WORLD): local x -200..200, z -450..50, y 0..260, offset by origin. */
  inner: Aabb;
  boxes: BoxSpec[];
  armchairId: string;
  coffeeTableId: string;
}

export const ROOM_WIDTH_CM = 400;
export const ROOM_DEPTH_CM = 500;
export const ROOM_HEIGHT_CM = 260;
export const ROOM_MIN_X = -200;
export const ROOM_MAX_X = 200;
export const ROOM_MIN_Z = -450;
export const ROOM_MAX_Z = 50;
export const ARMCHAIR_ID = "Armchair";
export const COFFEE_TABLE_ID = "CoffeeTable";

export function boxToAabb(center: vec3, size: vec3): Aabb {
  return {
    min: new vec3(center.x - size.x / 2, center.y - size.y / 2, center.z - size.z / 2),
    max: new vec3(center.x + size.x / 2, center.y + size.y / 2, center.z + size.z / 2),
  };
}

function roomBox(id: string, kind: SurfaceKind, c: vec3, s: vec3, collider: boolean, faces: boolean): BoxSpec {
  return {
    id: id,
    group: "Room",
    kind: kind,
    centerCm: c,
    sizeCm: s,
    draggable: false,
    pingable: collider,
    hasCollider: collider,
    hasFaces: faces,
    pulseOutline: false,
  };
}

function furniture(id: string, x: number, z: number, s: vec3, o: vec3, draggable: boolean): BoxSpec {
  return {
    id: id,
    group: "Furniture",
    kind: "furniture",
    centerCm: new vec3(o.x + x, o.y + s.y / 2, o.z + z),
    sizeCm: s,
    draggable: draggable,
    pingable: !draggable,
    hasCollider: true,
    hasFaces: true,
    pulseOutline: true,
  };
}

/** Room-local -> world (translation only). */
export function localToWorld(origin: vec3, local: vec3): vec3 {
  return new vec3(origin.x + local.x, origin.y + local.y, origin.z + local.z);
}

/** World -> room-local (translation only). */
export function worldToLocal(origin: vec3, world: vec3): vec3 {
  return new vec3(world.x - origin.x, world.y - origin.y, world.z - origin.z);
}

/**
 * Builds the full room at the brief's sizes, anchored at `origin` (WORLD position
 * of the wearer's start point on the floor). Every centre / bound is returned in
 * world cm; room-local (0,0,0) maps to `origin`.
 */
export function buildRoomLayout(origin: vec3): RoomLayout {
  const o = origin;
  const h = ROOM_HEIGHT_CM;
  const P = (x: number, y: number, z: number): vec3 => new vec3(o.x + x, o.y + y, o.z + z);
  const wallY = h / 2;
  const boxes: BoxSpec[] = [
    roomBox("Floor", "floor", P(0, -1, -200), new vec3(400, 2, 500), true, true),
    roomBox("Ceiling", "ceiling", P(0, h + 1, -200), new vec3(400, 2, 500), true, true),
    roomBox("WallNear", "wall", P(0, wallY, 51), new vec3(400, h, 2), true, true),
    roomBox("WallFar", "wall", P(0, wallY, -451), new vec3(400, h, 2), true, true),
    roomBox("WallLeft", "wall", P(-201, wallY, -200), new vec3(2, h, 500), true, true),
    roomBox("WallRight", "wall", P(201, wallY, -200), new vec3(2, h, 500), true, true),
    roomBox("Door", "door", P(0, 105, 49), new vec3(90, 210, 1), false, false),
    roomBox("Window", "window", P(0, 150, -449), new vec3(120, 120, 1), false, false),
    furniture("Sofa", 155, -250, new vec3(90, 85, 210), o, false),
    furniture(COFFEE_TABLE_ID, 60, -250, new vec3(60, 45, 110), o, false),
    furniture(ARMCHAIR_ID, -72.5, -250, new vec3(85, 90, 85), o, true),
    furniture("Bookshelf", -185, -100, new vec3(30, 180, 80), o, false),
    furniture("Desk", -135, -422.5, new vec3(110, 75, 55), o, false),
    furniture("DeskChair", -135, -370, new vec3(45, 85, 45), o, false),
  ];
  return {
    origin: new vec3(o.x, o.y, o.z),
    floorY: o.y,
    heightCm: h,
    inner: {
      min: P(ROOM_MIN_X, 0, ROOM_MIN_Z),
      max: P(ROOM_MAX_X, h, ROOM_MAX_Z),
    },
    boxes: boxes,
    armchairId: ARMCHAIR_ID,
    coffeeTableId: COFFEE_TABLE_ID,
  };
}

export function findBox(layout: RoomLayout, id: string): BoxSpec | null {
  for (let i = 0; i < layout.boxes.length; i++) {
    if (layout.boxes[i].id === id) {
      return layout.boxes[i];
    }
  }
  return null;
}
