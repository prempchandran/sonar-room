// SonarRoomGeometry.ts
// Owns MeshBuilder helpers + material cloning helpers for the Sonar Room overlay.
// Must not hold state or find scene objects. Units: cm, Lens world Y up.
// Additive display: callers should never pass black or dark colours.

const VERTEX_LAYOUT: any[] = [
    { name: "position", components: 3 },
    { name: "normal", components: 3 },
    { name: "texture0", components: 2 },
];

function newBuilder(): MeshBuilder {
    const mb: MeshBuilder = new MeshBuilder(VERTEX_LAYOUT);
    mb.topology = MeshTopology.Triangles;
    mb.indexType = MeshIndexType.UInt16;
    return mb;
}

// Appends an axis-aligned box (24 verts, 36 indices) into the given arrays.
function appendBox(verts: number[], indices: number[], cx: number, cy: number, cz: number,
                   sx: number, sy: number, sz: number): void {
    const hx: number = sx * 0.5;
    const hy: number = sy * 0.5;
    const hz: number = sz * 0.5;
    // Each face: normal, then 4 corners (CCW when viewed from outside).
    const faces: number[][] = [
        // +X
        [1, 0, 0, hx, -hy, hz, hx, -hy, -hz, hx, hy, -hz, hx, hy, hz],
        // -X
        [-1, 0, 0, -hx, -hy, -hz, -hx, -hy, hz, -hx, hy, hz, -hx, hy, -hz],
        // +Y
        [0, 1, 0, -hx, hy, hz, hx, hy, hz, hx, hy, -hz, -hx, hy, -hz],
        // -Y
        [0, -1, 0, -hx, -hy, -hz, hx, -hy, -hz, hx, -hy, hz, -hx, -hy, hz],
        // +Z
        [0, 0, 1, -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz],
        // -Z
        [0, 0, -1, hx, -hy, -hz, -hx, -hy, -hz, -hx, hy, -hz, hx, hy, -hz],
    ];
    const uvs: number[] = [0, 0, 1, 0, 1, 1, 0, 1];
    for (let f: number = 0; f < faces.length; f++) {
        const face: number[] = faces[f];
        const base: number = verts.length / 8;
        for (let c: number = 0; c < 4; c++) {
            verts.push(
                cx + face[3 + c * 3], cy + face[4 + c * 3], cz + face[5 + c * 3],
                face[0], face[1], face[2],
                uvs[c * 2], uvs[c * 2 + 1]
            );
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
}

function finish(mb: MeshBuilder, verts: number[], indices: number[]): RenderMesh {
    mb.appendVerticesInterleaved(verts);
    mb.appendIndices(indices);
    mb.updateMesh();
    return mb.getMesh();
}

export function buildBoxMesh(sizeCm: vec3): RenderMesh {
    const mb: MeshBuilder = newBuilder();
    const verts: number[] = [];
    const indices: number[] = [];
    appendBox(verts, indices, 0, 0, 0, sizeCm.x, sizeCm.y, sizeCm.z);
    return finish(mb, verts, indices);
}

export function buildBoxEdgeMesh(sizeCm: vec3, thicknessCm: number): RenderMesh {
    const mb: MeshBuilder = newBuilder();
    const verts: number[] = [];
    const indices: number[] = [];
    const t: number = Math.max(0.01, thicknessCm);
    const hx: number = sizeCm.x * 0.5;
    const hy: number = sizeCm.y * 0.5;
    const hz: number = sizeCm.z * 0.5;
    const signs: number[] = [-1, 1];
    for (let i: number = 0; i < 2; i++) {
        for (let j: number = 0; j < 2; j++) {
            const a: number = signs[i];
            const b: number = signs[j];
            // Edges along X (extended by t so corners close cleanly)
            appendBox(verts, indices, 0, a * hy, b * hz, sizeCm.x + t, t, t);
            // Edges along Y
            appendBox(verts, indices, a * hx, 0, b * hz, t, sizeCm.y + t, t);
            // Edges along Z
            appendBox(verts, indices, a * hx, b * hy, 0, t, t, sizeCm.z + t);
        }
    }
    return finish(mb, verts, indices);
}

export function buildRingsMesh(radiiCm: number[], widthCm: number, segments: number, centerWorld: vec3,
                               clipMinX: number, clipMaxX: number, clipMinZ: number, clipMaxZ: number): RenderMesh | null {
    const segs: number = Math.max(3, Math.floor(segments));
    const halfW: number = widthCm * 0.5;
    const cx: number = centerWorld.x;
    const cz: number = centerWorld.z;
    const verts: number[] = [];
    const indices: number[] = [];
    const step: number = (Math.PI * 2) / segs;
    const maxVerts: number = 65532;

    for (let r: number = 0; r < radiiCm.length; r++) {
        const inner: number = Math.max(0, radiiCm[r] - halfW);
        const outer: number = radiiCm[r] + halfW;
        if (outer <= 0) {
            continue;
        }
        let c0: number = 1;
        let s0: number = 0;
        for (let i: number = 0; i < segs; i++) {
            const ang: number = (i + 1) * step;
            const c1: number = Math.cos(ang);
            const s1: number = Math.sin(ang);

            const ix0: number = inner * c0, iz0: number = inner * s0;
            const ox0: number = outer * c0, oz0: number = outer * s0;
            const ix1: number = inner * c1, iz1: number = inner * s1;
            const ox1: number = outer * c1, oz1: number = outer * s1;

            const inside: boolean =
                inClip(cx + ix0, cz + iz0, clipMinX, clipMaxX, clipMinZ, clipMaxZ) &&
                inClip(cx + ox0, cz + oz0, clipMinX, clipMaxX, clipMinZ, clipMaxZ) &&
                inClip(cx + ix1, cz + iz1, clipMinX, clipMaxX, clipMinZ, clipMaxZ) &&
                inClip(cx + ox1, cz + oz1, clipMinX, clipMaxX, clipMinZ, clipMaxZ);

            if (inside && verts.length / 8 + 4 <= maxVerts) {
                const base: number = verts.length / 8;
                const u0: number = i / segs;
                const u1: number = (i + 1) / segs;
                verts.push(
                    ix0, 0, iz0, 0, 1, 0, u0, 0,
                    ox0, 0, oz0, 0, 1, 0, u0, 1,
                    ox1, 0, oz1, 0, 1, 0, u1, 1,
                    ix1, 0, iz1, 0, 1, 0, u1, 0
                );
                // Winding chosen so the face points +Y (counter-clockwise seen from above).
                indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
            }
            c0 = c1;
            s0 = s1;
        }
    }

    if (indices.length === 0) {
        return null;
    }
    return finish(newBuilder(), verts, indices);
}

function inClip(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): boolean {
    return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
}

/** Unit quad standing in the XY plane, x -0.5..0.5, y 0..1, facing +Z (gap curtain band). */
export function buildVerticalQuadMesh(): RenderMesh {
    const mb: MeshBuilder = newBuilder();
    const verts: number[] = [
        -0.5, 0, 0, 0, 0, 1, 0, 0,
        0.5, 0, 0, 0, 0, 1, 1, 0,
        0.5, 1, 0, 0, 0, 1, 1, 1,
        -0.5, 1, 0, 0, 0, 1, 0, 1,
    ];
    const indices: number[] = [0, 1, 2, 0, 2, 3];
    return finish(mb, verts, indices);
}

export function buildFloorQuadMesh(): RenderMesh {
    const mb: MeshBuilder = newBuilder();
    const verts: number[] = [
        -0.5, 0, 0.5, 0, 1, 0, 0, 0,
        0.5, 0, 0.5, 0, 1, 0, 1, 0,
        0.5, 0, -0.5, 0, 1, 0, 1, 1,
        -0.5, 0, -0.5, 0, 1, 0, 0, 1,
    ];
    const indices: number[] = [0, 1, 2, 0, 2, 3];
    return finish(mb, verts, indices);
}

export function cloneUnlitMaterial(base: Material, color: vec4): Material {
    const mat: Material = base.clone();
    try {
        const pass: Pass = mat.mainPass;
        pass.baseColor = color;
        pass.twoSided = true;
        pass.depthWrite = false;
    } catch (e) {
        print("SonarRoomGeometry: cloneUnlitMaterial property set failed: " + e);
    }
    return mat;
}

export function setMaterialColor(mat: Material, color: vec4): void {
    if (!mat || !mat.mainPass) {
        return;
    }
    try {
        mat.mainPass.baseColor = color;
    } catch (e) {
        print("SonarRoomGeometry: setMaterialColor failed: " + e);
    }
}

export function lerpColor(a: vec4, b: vec4, t: number): vec4 {
    const k: number = Math.min(1, Math.max(0, t));
    return new vec4(
        a.x + (b.x - a.x) * k,
        a.y + (b.y - a.y) * k,
        a.z + (b.z - a.z) * k,
        a.w + (b.w - a.w) * k
    );
}

export function withAlpha(c: vec4, a: number): vec4 {
    return new vec4(c.x, c.y, c.z, a);
}

export function attachMeshVisual(parent: SceneObject, name: string, mesh: RenderMesh, mat: Material): { obj: SceneObject; visual: RenderMeshVisual } {
    const obj: SceneObject = global.scene.createSceneObject(name);
    obj.setParent(parent);
    const tr: Transform = obj.getTransform();
    tr.setLocalPosition(vec3.zero());
    tr.setLocalRotation(quat.quatIdentity());
    tr.setLocalScale(vec3.one());
    const visual: RenderMeshVisual = obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    visual.mesh = mesh;
    visual.mainMaterial = mat;
    return { obj: obj, visual: visual };
}
