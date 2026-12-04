import * as THREE from "three";

export function parsePbrMeta(raw?: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

/**
 * Builds a CNC beveled rectangular perimeter frame (outer rounded contour with centered inner pocket).
 */
export function createBeveledFrameGeometry(
  outerW: number,
  outerD: number,
  innerW: number,
  innerD: number,
  depth: number,
  outerRadius = 0.055,
  bevelSize = 0.025,
  bevelThickness = 0.028,
): THREE.ExtrudeGeometry {
  const outer = createRoundedRectShape(outerW, outerD, outerRadius);
  const iw = innerW / 2;
  const id = innerD / 2;
  const hole = new THREE.Path();
  hole.moveTo(-iw, -id);
  hole.lineTo(-iw, id);
  hole.lineTo(iw, id);
  hole.lineTo(iw, -id);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Builds a smooth rounded CNC lower case shell matching the top frame corner radius.
 */
export function createRoundedCaseBaseGeometry(
  width: number,
  depth: number,
  height: number,
  radius = 0.055,
  bevelSize = 0.016,
  bevelThickness = 0.018,
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(width - bevelSize * 2, depth - bevelSize * 2, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, height - bevelThickness * 2),
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Builds a sculpted Cherry-profile dished keycap geometry with TWO material groups:
 * - group 0: 4 trapezoidal tapered walls (clean PBR material, no stretched legend)
 * - group 1: sculpted concave top face (square UV 0..1 mapped from top-down for crisp legends)
 */
export function createSculptedKeycapGeometry(
  width: number,
  depth: number,
  height: number,
  rowSlopeRad = 0,
): THREE.BufferGeometry {
  const segPerSide = 4;
  const ringCount = segPerSide * 4;
  const hwB = width / 2;
  const hdB = depth / 2;
  const hwM = (width * 0.87) / 2;
  const hdM = (depth * 0.85) / 2;
  const hwT = (width * 0.75) / 2;
  const hdT = (depth * 0.73) / 2;
  const rB = Math.min(0.016, hwB * 0.16);
  const rM = Math.min(0.014, hwM * 0.18);
  const rT = Math.min(0.012, hwT * 0.18);

  function sampleRoundedRectRing(hw: number, hd: number, r: number): [number, number][] {
    const pts: [number, number][] = [];
    const corners: [number, number, number][] = [
      [hw - r, -hd + r, -Math.PI / 2],
      [hw - r, hd - r, 0],
      [-hw + r, hd - r, Math.PI / 2],
      [-hw + r, -hd + r, Math.PI],
    ];
    for (let c = 0; c < 4; c++) {
      const [cx, cz, startA] = corners[c];
      for (let s = 0; s < segPerSide; s++) {
        const a = startA + (s / (segPerSide - 1)) * (Math.PI / 2);
        pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
    }
    return pts;
  }

  const ring0 = sampleRoundedRectRing(hwB, hdB, rB);
  const ring1 = sampleRoundedRectRing(hwM, hdM, rM);
  const ring2 = sampleRoundedRectRing(hwT, hdT, rT);

  const positions: number[] = [];
  const uvs: number[] = [];
  const wallIndices: number[] = [];
  const topIndices: number[] = [];

  const pushVertex = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };

  const dishDepth = 0.0085;
  const dishY = (x: number, z: number) => {
    const nx = Math.min(1, Math.abs(x) / Math.max(0.02, hwT));
    const scoop = dishDepth * (1 - nx * nx);
    return height - scoop - z * Math.sin(rowSlopeRad);
  };

  const idxR0: number[] = [];
  const idxR1: number[] = [];
  const idxR2Wall: number[] = [];
  const idxR2Top: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const [x0, z0] = ring0[i];
    idxR0.push(
      pushVertex(
        x0,
        0,
        z0,
        0.5 + x0 / Math.max(0.05, width),
        0.5 - z0 / Math.max(0.05, depth),
      ),
    );

    const [x1, z1] = ring1[i];
    idxR1.push(
      pushVertex(
        x1,
        height * 0.72 - z1 * Math.sin(rowSlopeRad) * 0.7,
        z1,
        0.5 + x1 / Math.max(0.05, width * 0.9),
        0.5 - z1 / Math.max(0.05, depth * 0.9),
      ),
    );

    const [x2, z2] = ring2[i];
    const topY = dishY(x2, z2);
    // Wall seam vertex so normals/materials separate crisply at rim
    idxR2Wall.push(
      pushVertex(
        x2,
        topY,
        z2,
        0.5 + x2 / Math.max(0.05, width * 0.8),
        0.5 - z2 / Math.max(0.05, depth * 0.8),
      ),
    );

    // Top face UV preserving 1:1 aspect ratio so wide keys (Shift, Enter, Backspace) never stretch text
    const unitTopSpan = Math.max(0.04, hdT * 2);
    const uTop = Math.min(1, Math.max(0, (x2 + hwT) / unitTopSpan));
    const vTop = Math.min(1, Math.max(0, 0.5 - z2 / unitTopSpan));
    idxR2Top.push(pushVertex(x2, topY, z2, uTop, vTop));
  }

  for (let i = 0; i < ringCount; i++) {
    const next = (i + 1) % ringCount;
    wallIndices.push(idxR0[i], idxR1[i], idxR0[next]);
    wallIndices.push(idxR0[next], idxR1[i], idxR1[next]);

    wallIndices.push(idxR1[i], idxR2Wall[i], idxR1[next]);
    wallIndices.push(idxR1[next], idxR2Wall[i], idxR2Wall[next]);
  }

  const unitCenterSpan = Math.max(0.04, hdT * 2);
  const centerIdx = pushVertex(
    0,
    dishY(0, 0) - 0.002,
    0,
    Math.min(1, hwT / unitCenterSpan),
    0.5,
  );
  for (let i = 0; i < ringCount; i++) {
    const next = (i + 1) % ringCount;
    topIndices.push(idxR2Top[i], centerIdx, idxR2Top[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...wallIndices, ...topIndices]);
  geo.clearGroups();
  geo.addGroup(0, wallIndices.length, 0);
  geo.addGroup(wallIndices.length, topIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}
