// SonarRoomGap.ts
// Owns pure gap/collision math for the Sonar Room experience; no scene access.
// World units are centimeters, Y up. All functions are side-effect free.

import { Aabb } from "./SonarRoomLayout";

const EPS: number = 0.01;
const MIN_GAP_WIDTH_CM: number = 2;

/** Nearest horizontal (XZ) distance between two boxes; 0 if they overlap in XZ. */
export function horizontalGapCm(a: Aabb, b: Aabb): number {
  const dx: number = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const dz: number = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return Math.sqrt(dx * dx + dz * dz);
}

/** Rounds v to the nearest multiple of step; step <= 0 returns v unchanged. */
export function roundTo(v: number, step: number): number {
  if (!(step > 0)) {
    return v;
  }
  return Math.round(v / step) * step;
}

function axisDist(p: number, lo: number, hi: number): number {
  if (p < lo) return lo - p;
  if (p > hi) return p - hi;
  return 0;
}

/** 3D distance from p to the closest point of box (0 when inside). */
export function nearestPointDistanceCm(p: vec3, box: Aabb): number {
  const dx: number = axisDist(p.x, box.min.x, box.max.x);
  const dy: number = axisDist(p.y, box.min.y, box.max.y);
  const dz: number = axisDist(p.z, box.min.z, box.max.z);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** XZ-only distance from p to the closest point of box (ignores y). */
export function horizontalDistanceToBoxCm(p: vec3, box: Aabb): number {
  const dx: number = axisDist(p.x, box.min.x, box.max.x);
  const dz: number = axisDist(p.z, box.min.z, box.max.z);
  return Math.sqrt(dx * dx + dz * dz);
}

export interface GapRegion {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function gapInterval(aMin: number, aMax: number, bMin: number, bMax: number): [number, number] {
  let lo: number;
  let hi: number;
  if (aMax <= bMin) {
    lo = aMax;
    hi = bMin;
  } else if (bMax <= aMin) {
    lo = bMax;
    hi = aMin;
  } else {
    lo = Math.max(aMin, bMin);
    hi = Math.min(aMax, bMax);
  }
  if (hi - lo < MIN_GAP_WIDTH_CM) {
    const c: number = (lo + hi) * 0.5;
    lo = c - MIN_GAP_WIDTH_CM * 0.5;
    hi = c + MIN_GAP_WIDTH_CM * 0.5;
  }
  return [lo, hi];
}

/** Floor rectangle between two boxes (per-axis gap or overlap, min 2 cm wide). */
export function gapRegion(a: Aabb, b: Aabb): GapRegion {
  const x: [number, number] = gapInterval(a.min.x, a.max.x, b.min.x, b.max.x);
  const z: [number, number] = gapInterval(a.min.z, a.max.z, b.min.z, b.max.z);
  return { minX: x[0], maxX: x[1], minZ: z[0], maxZ: z[1] };
}

export interface Obstacle {
  id: string;
  box: Aabb;
}

export interface MoveResult {
  pos: vec3;
  blockedBy: string | null;
}

interface AxisSpan {
  id: string;
  min: number;
  max: number;
}

interface AxisResult {
  v: number;
  blockedBy: string | null;
}

/** Swept 1D move of an interval [c-h, c+h] toward t, clamped by room and spans. */
function sweepAxis(c: number, t: number, h: number, roomMin: number, roomMax: number, spans: AxisSpan[]): AxisResult {
  let v: number = t;
  let blockedBy: string | null = null;
  const lo: number = roomMin + h;
  const hi: number = roomMax - h;
  const clamped: number = Math.min(Math.max(v, lo), hi);
  if (clamped !== v) {
    v = clamped;
    blockedBy = "Wall";
  }
  const movingPos: boolean = v > c;
  const movingNeg: boolean = v < c;
  if (!movingPos && !movingNeg) {
    return { v: v, blockedBy: blockedBy };
  }
  for (const s of spans) {
    const overlapping: boolean = s.min < c + h - EPS && s.max > c - h + EPS;
    const centre: number = (s.min + s.max) * 0.5;
    if (movingPos) {
      if (overlapping) {
        if (centre > c && v > c) { v = c; blockedBy = s.id; }
      } else if (s.min >= c + h - EPS && v + h > s.min) {
        const cand: number = Math.max(c, s.min - h);
        if (cand < v) { v = cand; blockedBy = s.id; }
      }
    } else {
      if (overlapping) {
        if (centre < c && v < c) { v = c; blockedBy = s.id; }
      } else if (s.max <= c - h + EPS && v - h < s.max) {
        const cand: number = Math.min(c, s.max + h);
        if (cand > v) { v = cand; blockedBy = s.id; }
      }
    }
  }
  return { v: v, blockedBy: blockedBy };
}

/** Slides a floor box toward desired in X then Z; y always stays cur.y. */
export function resolveArmchairMove(cur: vec3, desired: vec3, halfSize: vec3, obstacles: Obstacle[], roomInner: Aabb): MoveResult {
  const xSpans: AxisSpan[] = [];
  for (const o of obstacles) {
    if (o.box.min.z < cur.z + halfSize.z - EPS && o.box.max.z > cur.z - halfSize.z + EPS) {
      xSpans.push({ id: o.id, min: o.box.min.x, max: o.box.max.x });
    }
  }
  const xr: AxisResult = sweepAxis(cur.x, desired.x, halfSize.x, roomInner.min.x, roomInner.max.x, xSpans);
  const newX: number = xr.v;

  const zSpans: AxisSpan[] = [];
  for (const o of obstacles) {
    if (o.box.min.x < newX + halfSize.x - EPS && o.box.max.x > newX - halfSize.x + EPS) {
      zSpans.push({ id: o.id, min: o.box.min.z, max: o.box.max.z });
    }
  }
  const zr: AxisResult = sweepAxis(cur.z, desired.z, halfSize.z, roomInner.min.z, roomInner.max.z, zSpans);
  const newZ: number = zr.v;

  const blockedBy: string | null = zr.blockedBy !== null ? zr.blockedBy : xr.blockedBy;
  return { pos: new vec3(newX, cur.y, newZ), blockedBy: blockedBy };
}
