"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createBeveledFrameGeometry,
  createRoundedCaseBaseGeometry,
  createSculptedKeycapGeometry,
  parsePbrMeta,
} from "@/components/three/keyboard-common";
import {
  getKeycapLegendTexture,
  getProceduralTextures,
} from "@/components/three/studio-environment";
import type { ProceduralModelProps } from "@/components/three/Arc01ProceduralModel";

interface K75KeySpec {
  u: number;
  gapBefore?: number;
  role: "alpha" | "mod" | "accent";
  legend: string;
}

// Authentic 84-key 75% ANSI layout (NO rotary knob; Esc | F1-F4 | F5-F8 | F9-F12 | Insert Delete)
const K75_ROWS: { rowOffsetZ?: number; slope: number; keys: K75KeySpec[] }[] = [
  // Row 0 (Function row): 1 + 0.5 + 4 + 0.25 + 4 + 0.25 + 4 + 0.25 + 2 = 16.25u total width -> normalize with 0.25 gap
  {
    slope: -0.04,
    keys: [
      { u: 1, role: "accent", legend: "Esc" },
      { u: 1, gapBefore: 0.25, role: "mod", legend: "F1" },
      { u: 1, role: "mod", legend: "F2" },
      { u: 1, role: "mod", legend: "F3" },
      { u: 1, role: "mod", legend: "F4" },
      { u: 1, gapBefore: 0.25, role: "alpha", legend: "F5" },
      { u: 1, role: "alpha", legend: "F6" },
      { u: 1, role: "alpha", legend: "F7" },
      { u: 1, role: "alpha", legend: "F8" },
      { u: 1, gapBefore: 0.25, role: "mod", legend: "F9" },
      { u: 1, role: "mod", legend: "F10" },
      { u: 1, role: "mod", legend: "F11" },
      { u: 1, role: "mod", legend: "F12" },
      { u: 1, gapBefore: 0.25, role: "mod", legend: "Insert" },
      { u: 1, role: "mod", legend: "Delete" },
    ],
  },
  // Row 1 (Number row): 14 + 2 = 16u
  {
    rowOffsetZ: 0.14,
    slope: -0.02,
    keys: [
      { u: 1, role: "alpha", legend: "~\n`" },
      { u: 1, role: "alpha", legend: "!\n1" },
      { u: 1, role: "alpha", legend: "@\n2" },
      { u: 1, role: "alpha", legend: "#\n3" },
      { u: 1, role: "alpha", legend: "$\n4" },
      { u: 1, role: "alpha", legend: "%\n5" },
      { u: 1, role: "alpha", legend: "^\n6" },
      { u: 1, role: "alpha", legend: "&\n7" },
      { u: 1, role: "alpha", legend: "*\n8" },
      { u: 1, role: "alpha", legend: "(\n9" },
      { u: 1, role: "alpha", legend: ")\n0" },
      { u: 1, role: "alpha", legend: "_\n-" },
      { u: 1, role: "alpha", legend: "+\n=" },
      { u: 2, role: "mod", legend: "Backspace" },
      { u: 1, role: "mod", legend: "Home" },
    ],
  },
  // Row 2 (QWERTY): 1.5 + 12 + 1.5 + 1 = 16u
  {
    slope: 0.0,
    keys: [
      { u: 1.5, role: "mod", legend: "Tab" },
      { u: 1, role: "alpha", legend: "Q" },
      { u: 1, role: "alpha", legend: "W" },
      { u: 1, role: "alpha", legend: "E" },
      { u: 1, role: "alpha", legend: "R" },
      { u: 1, role: "alpha", legend: "T" },
      { u: 1, role: "alpha", legend: "Y" },
      { u: 1, role: "alpha", legend: "U" },
      { u: 1, role: "alpha", legend: "I" },
      { u: 1, role: "alpha", legend: "O" },
      { u: 1, role: "alpha", legend: "P" },
      { u: 1, role: "alpha", legend: "{\n[" },
      { u: 1, role: "alpha", legend: "}\n]" },
      { u: 1.5, role: "alpha", legend: "|\n\\" },
      { u: 1, role: "mod", legend: "PgUp" },
    ],
  },
  // Row 3 (ASDF): 1.75 + 11 + 2.25 + 1 = 16u
  {
    slope: 0.02,
    keys: [
      { u: 1.75, role: "mod", legend: "Caps Lock" },
      { u: 1, role: "alpha", legend: "A" },
      { u: 1, role: "alpha", legend: "S" },
      { u: 1, role: "alpha", legend: "D" },
      { u: 1, role: "alpha", legend: "F" },
      { u: 1, role: "alpha", legend: "G" },
      { u: 1, role: "alpha", legend: "H" },
      { u: 1, role: "alpha", legend: "J" },
      { u: 1, role: "alpha", legend: "K" },
      { u: 1, role: "alpha", legend: "L" },
      { u: 1, role: "alpha", legend: ":\n;" },
      { u: 1, role: "alpha", legend: '"\n\'' },
      { u: 2.25, role: "mod", legend: "Enter" },
      { u: 1, role: "mod", legend: "PgDn" },
    ],
  },
  // Row 4 (ZXCV): 2.25 + 10 + 1.75 + 1 + 1 = 16u
  {
    slope: 0.04,
    keys: [
      { u: 2.25, role: "mod", legend: "Shift" },
      { u: 1, role: "alpha", legend: "Z" },
      { u: 1, role: "alpha", legend: "X" },
      { u: 1, role: "alpha", legend: "C" },
      { u: 1, role: "alpha", legend: "V" },
      { u: 1, role: "alpha", legend: "B" },
      { u: 1, role: "alpha", legend: "N" },
      { u: 1, role: "alpha", legend: "M" },
      { u: 1, role: "alpha", legend: "<\n," },
      { u: 1, role: "alpha", legend: ">\n." },
      { u: 1, role: "alpha", legend: "?\n/" },
      { u: 1.75, role: "mod", legend: "Shift" },
      { u: 1, role: "mod", legend: "↑" },
      { u: 1, role: "mod", legend: "End" },
    ],
  },
  // Row 5 (Bottom mods + arrows): 1.25*3 + 6.25 + 1*3 + 1*3 = 16u
  {
    slope: 0.05,
    keys: [
      { u: 1.25, role: "mod", legend: "Ctrl" },
      { u: 1.25, role: "mod", legend: "Win" },
      { u: 1.25, role: "mod", legend: "Alt" },
      { u: 6.25, role: "mod", legend: "" },
      { u: 1, role: "mod", legend: "Alt" },
      { u: 1, role: "mod", legend: "Fn" },
      { u: 1, role: "mod", legend: "Ctrl" },
      { u: 1, role: "mod", legend: "←" },
      { u: 1, role: "mod", legend: "↓" },
      { u: 1, role: "mod", legend: "→" },
    ],
  },
];

function resolveHeroK75Preset(primaryHex?: string, accentHex?: string) {
  const p = (primaryHex || "").toUpperCase();
  if (p === "#EAE6DD") {
    // Alabaster E-White (matches 02-ewhite.webp)
    return {
      caseHex: "#EAE6DD",
      metalness: 0.14,
      roughness: 0.36,
      alphaHex: "#F0EDE5",
      modHex: "#DDD8CC",
      accentCapHex: "#DDD8CC",
      stripeHex: "#C7C3B8",
      weightHex: "#B8B4AC",
    };
  }
  if (p === "#B4B4AE") {
    // Raw Titanium Silver (matches 03-titanium.webp)
    return {
      caseHex: "#B4B4AE",
      metalness: 0.92,
      roughness: 0.24,
      alphaHex: "#2F3137",
      modHex: "#1F2126",
      accentCapHex: accentHex || "#C89B6E",
      stripeHex: accentHex || "#C89B6E",
      weightHex: "#C89B6E",
    };
  }
  // Obsidian Vermilion default (matches 01-obsidian.webp)
  return {
    caseHex: primaryHex || "#1E1F24",
    metalness: 0.85,
    roughness: 0.32,
    alphaHex: "#2A2C32",
    modHex: "#202227",
    accentCapHex: "#B8251E",
    stripeHex: "#C82820",
    weightHex: "#C89B6E",
  };
}

export function K75ProceduralModel({
  selected,
  primaryHex,
  accentHex,
  explodeFactor = 0,
  onClickMesh,
  autoSpin = false,
}: ProceduralModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const smoothExplode = useRef(explodeFactor);
  const targetExplode = useRef(explodeFactor);
  targetExplode.current = explodeFactor;

  const lowerCaseRef = useRef<THREE.Group>(null);
  const foamRef = useRef<THREE.Group>(null);
  const pcbRef = useRef<THREE.Group>(null);
  const gasketRef = useRef<THREE.Group>(null);
  const plateRef = useRef<THREE.Group>(null);
  const switchRef = useRef<THREE.Group>(null);
  const topFrameRef = useRef<THREE.Group>(null);
  const keycapRef = useRef<THREE.Group>(null);

  const textures = useMemo(() => getProceduralTextures(), []);

  const targets = useMemo(() => {
    const hasStudioSelection = Boolean(selected && Object.keys(selected).length > 0);
    if (!hasStudioSelection) {
      const hero = resolveHeroK75Preset(primaryHex, accentHex);
      return {
        caseColor: new THREE.Color(hero.caseHex),
        caseMetalness: hero.metalness,
        caseRoughness: hero.roughness,
        caseOpacity: 1,
        weightColor: new THREE.Color(hero.weightHex),
        plateColor: new THREE.Color("#222328"),
        plateMetalness: 0.35,
        plateRoughness: 0.45,
        plateIsPc: false,
        switchColor: new THREE.Color("#EA5A3D"),
        alphaHex: hero.alphaHex,
        modHex: hero.modHex,
        accentHex: hero.accentCapHex,
        stripeColor: new THREE.Color(hero.stripeHex),
      };
    }

    const caseOpt = selected?.caseFinish;
    const casePbr = parsePbrMeta(caseOpt?.pbrMaterialJson);
    const plateOpt = selected?.plate;
    const platePbr = parsePbrMeta(plateOpt?.pbrMaterialJson);
    const switchOpt = selected?.switchType;
    const switchPbr = parsePbrMeta(switchOpt?.pbrMaterialJson);

    const isEWhiteCase = caseOpt?.code === "case-ewhite";
    const alphaHex = selected?.keycapAlpha?.swatchHex || "#2A2C32";
    const modHex = selected?.keycapMod?.swatchHex || "#1E2025";
    const accentCode = selected?.keycapAccent?.code;
    const rawAccentHex =
      accentCode === "kc-ac-vermilion"
        ? "#B8251E"
        : selected?.keycapAccent?.swatchHex || "#B8251E";
    const stripeHex =
      accentCode === "kc-ac-mono"
        ? isEWhiteCase
          ? "#C7C3B8"
          : "#34363D"
        : accentCode === "kc-ac-vermilion"
          ? "#C82820"
          : rawAccentHex;
    const escHex = accentCode === "kc-ac-mono" ? modHex : rawAccentHex;

    return {
      caseColor: new THREE.Color(caseOpt?.swatchHex || "#1E1F24"),
      caseMetalness: typeof casePbr.metalness === "number" ? casePbr.metalness : 0.85,
      caseRoughness: typeof casePbr.roughness === "number" ? casePbr.roughness : 0.32,
      caseOpacity: typeof casePbr.opacity === "number" ? casePbr.opacity : 1,
      weightColor: new THREE.Color(
        (typeof casePbr.weightHex === "string" && casePbr.weightHex) || "#C89B6E",
      ),
      plateColor: new THREE.Color(plateOpt?.swatchHex || "#1B1C20"),
      plateMetalness: typeof platePbr.metalness === "number" ? platePbr.metalness : 0.78,
      plateRoughness: typeof platePbr.roughness === "number" ? platePbr.roughness : 0.3,
      plateIsPc:
        plateOpt?.code?.includes("pc") || plateOpt?.name?.toLowerCase().includes("polycarbonate"),
      switchColor: new THREE.Color(
        (typeof switchPbr.stemHex === "string" && switchPbr.stemHex) ||
          switchOpt?.swatchHex ||
          "#EA5A3D",
      ),
      alphaHex,
      modHex,
      accentHex: escHex,
      stripeColor: new THREE.Color(stripeHex),
    };
  }, [accentHex, primaryHex, selected]);

  const materials = useMemo(() => {
    const caseMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1E1F24"),
      metalness: 0.85,
      roughness: 0.32,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0024,
      roughnessMap: textures.brushedMetal,
      clearcoat: 0.22,
      clearcoatRoughness: 0.26,
    });
    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C82820"),
      metalness: 0.9,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.16,
    });
    const brassWeightMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C89B6E"),
      metalness: 0.94,
      roughness: 0.2,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.003,
      clearcoat: 0.38,
      clearcoatRoughness: 0.16,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#141518"),
      metalness: 0.04,
      roughness: 0.9,
      bumpMap: textures.leatherBump,
      bumpScale: 0.004,
    });
    const pcbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#0E1512"),
      metalness: 0.32,
      roughness: 0.45,
    });
    const pcbGoldMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D4A95A"),
      metalness: 0.94,
      roughness: 0.22,
    });
    const plateMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1B1C20"),
      metalness: 0.78,
      roughness: 0.3,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0025,
    });
    const switchHousingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1F2026"),
      metalness: 0.08,
      roughness: 0.32,
      transparent: true,
      opacity: 0.84,
    });
    const switchStemMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#EA5A3D"),
      metalness: 0.16,
      roughness: 0.36,
    });
    const gasketMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#D84A2E"),
      metalness: 0.05,
      roughness: 0.72,
    });
    const alphaWallMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#2A2C32"),
      metalness: 0.04,
      roughness: 0.56,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.0022,
      clearcoat: 0.06,
      clearcoatRoughness: 0.62,
    });
    const modWallMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#202227"),
      metalness: 0.04,
      roughness: 0.56,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.0022,
      clearcoat: 0.06,
      clearcoatRoughness: 0.62,
    });
    const accentWallMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#B8251E"),
      metalness: 0.08,
      roughness: 0.46,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.002,
      clearcoat: 0.12,
      clearcoatRoughness: 0.44,
    });
    return {
      caseMat,
      stripeMat,
      brassWeightMat,
      foamMat,
      pcbMat,
      pcbGoldMat,
      plateMat,
      switchHousingMat,
      switchStemMat,
      gasketMat,
      alphaWallMat,
      modWallMat,
      accentWallMat,
    };
  }, [textures]);

  const legendMaterialsByKey = useMemo(() => {
    const map = new Map<string, THREE.MeshPhysicalMaterial[]>();
    const makeTop = (legend: string, bgHex: string, wall: THREE.MeshPhysicalMaterial) => {
      const k = `${legend}__${bgHex}`;
      let pair = map.get(k);
      if (!pair) {
        const topMat = new THREE.MeshPhysicalMaterial({
          map: getKeycapLegendTexture(legend, bgHex),
          roughness: 0.52,
          metalness: 0.04,
          bumpMap: textures.pbtKeycapBump,
          bumpScale: 0.0018,
          clearcoat: 0.08,
          clearcoatRoughness: 0.56,
        });
        pair = [wall, topMat];
        map.set(k, pair);
      }
      return pair;
    };

    return { makeTop };
  }, [textures.pbtKeycapBump]);

  const layout = useMemo(() => {
    const unit = 0.194;
    const gap = 0.02;
    const keyDepth = unit - gap;
    const innerW = 16 * unit;
    const innerD = 6 * unit + 0.14 * unit;

    const geoCache = new Map<string, THREE.BufferGeometry>();
    const items: {
      x: number;
      z: number;
      geo: THREE.BufferGeometry;
      role: "alpha" | "mod" | "accent";
      legend: string;
    }[] = [];

    let cursorZ = -innerD / 2;
    K75_ROWS.forEach((row, rIdx) => {
      if (row.rowOffsetZ) cursorZ += row.rowOffsetZ * unit;
      const z = cursorZ + unit * 0.5;
      cursorZ += unit;
      const height = rIdx === 0 || rIdx === 1 ? 0.095 : rIdx === 5 ? 0.088 : 0.082;

      let cursorX = -innerW / 2;
      row.keys.forEach((key) => {
        if (key.gapBefore) cursorX += key.gapBefore * unit;
        const centerX = cursorX + (key.u * unit) / 2;
        cursorX += key.u * unit;

        const keyW = key.u * unit - gap;
        const gKey = `${key.u.toFixed(2)}_${rIdx}`;
        let geo = geoCache.get(gKey);
        if (!geo) {
          geo = createSculptedKeycapGeometry(keyW, keyDepth, height, row.slope);
          geoCache.set(gKey, geo);
        }

        items.push({
          x: centerX,
          z,
          geo,
          role: key.role,
          legend: key.legend,
        });
      });
    });

    const bezelSide = 0.11;
    const outerW = innerW + bezelSide * 2;
    const outerD = innerD + bezelSide * 2;
    const topFrameGeo = createBeveledFrameGeometry(
      outerW,
      outerD,
      innerW + 0.024,
      innerD + 0.024,
      0.082,
      0.058,
      0.022,
      0.024,
    );
    const lowerBaseGeo = createRoundedCaseBaseGeometry(
      outerW - 0.008,
      outerD - 0.008,
      0.132,
      0.056,
      0.015,
      0.016,
    );
    // Thin crisp anodized waist pinstripe hugging the lower case perimeter seam
    const waistStripeGeo = createRoundedCaseBaseGeometry(
      outerW - 0.002,
      outerD - 0.002,
      0.016,
      0.058,
      0.003,
      0.003,
    );

    const gasketPositions: [number, number][] = [];
    for (let i = -2; i <= 2; i++) {
      gasketPositions.push([i * (innerW * 0.21), -innerD / 2 - 0.016]);
      gasketPositions.push([i * (innerW * 0.21), innerD / 2 + 0.016]);
    }
    gasketPositions.push([-innerW / 2 - 0.016, 0], [innerW / 2 + 0.016, 0]);

    return {
      items,
      innerW,
      innerD,
      outerW,
      outerD,
      topFrameGeo,
      lowerBaseGeo,
      waistStripeGeo,
      gasketPositions,
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(1, delta * 9);
    materials.caseMat.color.lerp(targets.caseColor, dt);
    materials.caseMat.metalness = THREE.MathUtils.lerp(
      materials.caseMat.metalness,
      targets.caseMetalness,
      dt,
    );
    materials.caseMat.roughness = THREE.MathUtils.lerp(
      materials.caseMat.roughness,
      targets.caseRoughness,
      dt,
    );
    const nextOp = THREE.MathUtils.lerp(materials.caseMat.opacity, targets.caseOpacity, dt);
    const shouldTransp = nextOp < 0.99;
    if (materials.caseMat.transparent !== shouldTransp) {
      materials.caseMat.transparent = shouldTransp;
      materials.caseMat.needsUpdate = true;
    }
    materials.caseMat.opacity = nextOp;

    materials.stripeMat.color.lerp(targets.stripeColor, dt);
    materials.brassWeightMat.color.lerp(targets.weightColor, dt);
    materials.plateMat.color.lerp(targets.plateColor, dt);
    materials.plateMat.metalness = THREE.MathUtils.lerp(
      materials.plateMat.metalness,
      targets.plateMetalness,
      dt,
    );
    materials.plateMat.roughness = THREE.MathUtils.lerp(
      materials.plateMat.roughness,
      targets.plateRoughness,
      dt,
    );
    const targetPlateOp = targets.plateIsPc ? 0.64 : 1;
    const plateTransp = targetPlateOp < 0.99;
    if (materials.plateMat.transparent !== plateTransp) {
      materials.plateMat.transparent = plateTransp;
      materials.plateMat.needsUpdate = true;
    }
    materials.plateMat.opacity = THREE.MathUtils.lerp(materials.plateMat.opacity, targetPlateOp, dt);

    materials.switchStemMat.color.lerp(targets.switchColor, dt);
    materials.alphaWallMat.color.lerp(new THREE.Color(targets.alphaHex), dt);
    materials.modWallMat.color.lerp(new THREE.Color(targets.modHex), dt);
    materials.accentWallMat.color.lerp(new THREE.Color(targets.accentHex), dt);

    smoothExplode.current = THREE.MathUtils.lerp(smoothExplode.current, targetExplode.current, dt);
    const ex = smoothExplode.current;
    if (lowerCaseRef.current) lowerCaseRef.current.position.y = -0.56 * ex;
    if (foamRef.current) foamRef.current.position.y = -0.36 * ex;
    if (pcbRef.current) pcbRef.current.position.y = -0.18 * ex;
    if (gasketRef.current) gasketRef.current.position.y = 0.0;
    if (plateRef.current) plateRef.current.position.y = 0.16 * ex;
    if (switchRef.current) switchRef.current.position.y = 0.36 * ex;
    if (topFrameRef.current) topFrameRef.current.position.y = 0.54 * ex;
    if (keycapRef.current) keycapRef.current.position.y = 0.8 * ex;

    if (autoSpin && rootRef.current) {
      rootRef.current.rotation.y += delta * 0.22;
    }
  });

  return (
    <group
      ref={rootRef}
      rotation={[0.3, -0.34, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClickMesh?.();
      }}
    >
      {/* Ergonomic 6.5 degree typing tilt */}
      <group rotation={[0.113, 0, 0]}>
        {/* Layer 1: Rounded CNC Lower Case + Anodized Pinstripe + PVD Brass Weight + Feet */}
        <group ref={lowerCaseRef}>
          <mesh
            position={[0, -0.098, 0]}
            geometry={layout.lowerBaseGeo}
            material={materials.caseMat}
          />
          <mesh
            position={[0, -0.044, 0]}
            geometry={layout.waistStripeGeo}
            material={materials.stripeMat}
          />
          <mesh position={[0, -0.168, 0.06]} material={materials.brassWeightMat}>
            <boxGeometry args={[layout.outerW * 0.56, 0.016, layout.outerD * 0.34]} />
          </mesh>
          <mesh
            position={[-layout.outerW * 0.25, -0.088, -layout.outerD / 2 - 0.005]}
            material={materials.brassWeightMat}
          >
            <boxGeometry args={[0.24, 0.044, 0.014]} />
          </mesh>
          {[-1.25, 1.25].map((fx) =>
            [-0.46, 0.46].map((fz) => (
              <mesh key={`foot-${fx}-${fz}`} position={[fx, -0.172, fz]} material={materials.foamMat}>
                <cylinderGeometry args={[0.075, 0.075, 0.012, 18]} />
              </mesh>
            )),
          )}
        </group>

        {/* Layer 2: Poron Acoustic Case Foam */}
        <group ref={foamRef}>
          <mesh position={[0, -0.028, 0]} material={materials.foamMat}>
            <boxGeometry args={[layout.innerW - 0.04, 0.018, layout.innerD - 0.04]} />
          </mesh>
        </group>

        {/* Layer 3: Gold-Trace Hotswap PCB */}
        <group ref={pcbRef}>
          <mesh position={[0, -0.008, 0]} material={materials.pcbMat}>
            <boxGeometry args={[layout.innerW, 0.018, layout.innerD]} />
          </mesh>
          <mesh position={[0, 0.003, 0]} material={materials.pcbGoldMat}>
            <boxGeometry args={[layout.innerW * 0.88, 0.004, 0.012]} />
          </mesh>
          <mesh position={[0, 0.003, -0.25]} material={materials.pcbGoldMat}>
            <boxGeometry args={[layout.innerW * 0.72, 0.004, 0.01]} />
          </mesh>
        </group>

        {/* Layer 4: 12 Silicone Gasket Mount Socks */}
        <group ref={gasketRef}>
          {layout.gasketPositions.map(([gx, gz], idx) => (
            <mesh key={`gsk-${idx}`} position={[gx, 0.014, gz]} material={materials.gasketMat}>
              <boxGeometry args={[0.14, 0.016, 0.032]} />
            </mesh>
          ))}
        </group>

        {/* Layer 5: Switch Plate */}
        <group ref={plateRef}>
          <mesh position={[0, 0.022, 0]} material={materials.plateMat}>
            <boxGeometry args={[layout.innerW + 0.02, 0.018, layout.innerD + 0.02]} />
          </mesh>
        </group>

        {/* Layer 6: 84 Mechanical Switches + Cross Stems */}
        <group ref={switchRef}>
          {layout.items.map((item, idx) => (
            <group key={`sw-${idx}`} position={[item.x, 0.052, item.z]}>
              <mesh material={materials.switchHousingMat}>
                <boxGeometry args={[0.112, 0.046, 0.112]} />
              </mesh>
              <mesh position={[0, 0.032, 0]} material={materials.switchStemMat}>
                <boxGeometry args={[0.044, 0.028, 0.016]} />
              </mesh>
              <mesh position={[0, 0.032, 0]} material={materials.switchStemMat}>
                <boxGeometry args={[0.016, 0.028, 0.044]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Layer 7: Beveled CNC Aluminum Top Frame (NO Rotary Knob) */}
        <group ref={topFrameRef}>
          <mesh position={[0, 0.018, 0]} geometry={layout.topFrameGeo} material={materials.caseMat} />
        </group>

        {/* Layer 8: All 84 Sculpted Cherry Keycaps with Auto-Contrast Legends */}
        <group ref={keycapRef}>
          {layout.items.map((item, idx) => {
            const bgHex =
              item.role === "accent"
                ? targets.accentHex
                : item.role === "mod"
                  ? targets.modHex
                  : targets.alphaHex;
            const wallMat =
              item.role === "accent"
                ? materials.accentWallMat
                : item.role === "mod"
                  ? materials.modWallMat
                  : materials.alphaWallMat;
            const mats = legendMaterialsByKey.makeTop(item.legend, bgHex, wallMat);
            return (
              <mesh
                key={`kc-${idx}`}
                position={[item.x, 0.072, item.z]}
                geometry={item.geo}
                material={mats}
              />
            );
          })}
        </group>
      </group>
    </group>
  );
}
