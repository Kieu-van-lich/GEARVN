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
  createBrandWordmarkTexture,
  getKeycapLegendTexture,
  getProceduralTextures,
} from "@/components/three/studio-environment";
import type { ProceduralModelProps } from "@/components/three/Arc01ProceduralModel";

interface K65KeySpec {
  u: number;
  gapBefore?: number;
  role: "alpha" | "mod" | "accent" | "arrow";
  legend: string;
}

// Strict compact 5-row 67-key 65% ANSI layout matching 01-stealth.webp & 02-frost.webp (with 0.5u arrow blocker)
const K65_ROWS: { slope: number; keys: K65KeySpec[] }[] = [
  // Row 4: Esc + 1..= (12) + Backspace 2u + 1u TopRight = 16u (15 keys)
  {
    slope: -0.035,
    keys: [
      { u: 1, role: "accent", legend: "Esc" },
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
      { u: 2, role: "mod", legend: "←" },
      { u: 1, role: "mod", legend: "" },
    ],
  },
  // Row 3: Tab 1.5 + QWERTY(12) + \ 1.5 + Del = 16u (15 keys)
  {
    slope: -0.015,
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
      { u: 1, role: "mod", legend: "Del" },
    ],
  },
  // Row 2: Caps 1.75 + ASDF(11) + Enter 2.25 + PgUp = 16u (14 keys)
  {
    slope: 0.01,
    keys: [
      { u: 1.75, role: "mod", legend: "Caps" },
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
      { u: 1, role: "mod", legend: "PgUp" },
    ],
  },
  // Row 1: LShift 2.25 + ZXCV(10) + RShift 1.75 + ↑ + End = 16u (14 keys)
  {
    slope: 0.03,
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
      { u: 1, role: "arrow", legend: "↑" },
      { u: 1, role: "mod", legend: "End" },
    ],
  },
  // Row 0: Ctrl(1.25) + Win(1.25) + Alt(1.25) + Space(6.25) + Alt(1.25) + Fn(1.25) + [0.5u blocker] + ← ↓ → = 16u (9 keys)
  {
    slope: 0.045,
    keys: [
      { u: 1.25, role: "mod", legend: "Ctrl" },
      { u: 1.25, role: "mod", legend: "Win" },
      { u: 1.25, role: "mod", legend: "Alt" },
      { u: 6.25, role: "mod", legend: "" },
      { u: 1.25, role: "mod", legend: "Alt" },
      { u: 1.25, role: "mod", legend: "Fn" },
      { u: 1, gapBefore: 0.5, role: "arrow", legend: "←" },
      { u: 1, role: "arrow", legend: "↓" },
      { u: 1, role: "arrow", legend: "→" },
    ],
  },
];

export function K65ProceduralModel({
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

  const baseRef = useRef<THREE.Group>(null);
  const pcbRef = useRef<THREE.Group>(null);
  const plateRef = useRef<THREE.Group>(null);
  const switchRef = useRef<THREE.Group>(null);
  const topBezelRef = useRef<THREE.Group>(null);
  const keycapRef = useRef<THREE.Group>(null);

  const textures = useMemo(() => getProceduralTextures(), []);

  const targets = useMemo(() => {
    const hasStudioSelection = Boolean(selected && Object.keys(selected).length > 0);
    const caseOpt = selected?.caseFinish;
    const casePbr = parsePbrMeta(caseOpt?.pbrMaterialJson);
    const plateOpt = selected?.plate;
    const platePbr = parsePbrMeta(plateOpt?.pbrMaterialJson);
    const switchOpt = selected?.switchType;
    const switchPbr = parsePbrMeta(switchOpt?.pbrMaterialJson);

    const caseHex = caseOpt?.swatchHex || primaryHex || "#1C1D21";
    const isFrostCase = caseOpt?.code === "k65-case-frost" || caseHex.toUpperCase() === "#9EA2A8";

    const alphaHex =
      selected?.keycapAlpha?.swatchHex || (isFrostCase ? "#DCD8D0" : "#24252A");
    const alphaColor = new THREE.Color(alphaHex);
    const modHex = `#${alphaColor.clone().multiplyScalar(0.92).getHexString()}`;

    const accentOpt = selected?.keycapAccent;
    const isStealthAccent =
      !accentOpt || accentOpt.code === "k65-ac-stealth" || (!hasStudioSelection && !accentHex);
    const escAndArrowHex = isStealthAccent
      ? modHex
      : accentOpt?.swatchHex || accentHex || "#EA5A3D";
    const stripeHex = isStealthAccent
      ? (typeof casePbr.stripeHex === "string" && casePbr.stripeHex) || "#D08D5B"
      : accentOpt?.swatchHex || "#D08D5B";

    const isCarbonPlate = Boolean(
      plateOpt?.code?.includes("cf") || plateOpt?.name?.toLowerCase().includes("carbon"),
    );

    return {
      caseColor: new THREE.Color(caseHex),
      caseMetalness: typeof casePbr.metalness === "number" ? casePbr.metalness : 0.85,
      caseRoughness: typeof casePbr.roughness === "number" ? casePbr.roughness : 0.28,
      plateColor: new THREE.Color(plateOpt?.swatchHex || "#26282E"),
      plateMetalness: typeof platePbr.metalness === "number" ? platePbr.metalness : 0.84,
      plateRoughness: typeof platePbr.roughness === "number" ? platePbr.roughness : 0.28,
      isCarbonPlate,
      switchColor: new THREE.Color(
        (typeof switchPbr.stemHex === "string" && switchPbr.stemHex) ||
          switchOpt?.swatchHex ||
          "#5D9C76",
      ),
      alphaHex,
      modHex,
      accentHex: escAndArrowHex,
      stripeColor: new THREE.Color(stripeHex),
      underglowColor: new THREE.Color(escAndArrowHex),
      showUnderglow: !isStealthAccent,
      wordmarkColor: isFrostCase ? "#5A5C62" : "#9E9990",
    };
  }, [accentHex, primaryHex, selected]);

  const materials = useMemo(() => {
    const caseMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1C1D21"),
      metalness: 0.85,
      roughness: 0.28,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0028,
      roughnessMap: textures.brushedMetal,
      clearcoat: 0.24,
      clearcoatRoughness: 0.22,
    });
    // Brushed Warm Copper / Brushed Metal continuous 1/3 CNC pinstripe (#D08D5B)
    const copperStripeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D08D5B"),
      metalness: 0.92,
      roughness: 0.24,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0022,
      clearcoat: 0.42,
      clearcoatRoughness: 0.16,
    });
    const plateMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#26282E"),
      metalness: 0.84,
      roughness: 0.28,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0025,
    });
    const plateCarbonMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1A1C21"),
      metalness: 0.36,
      roughness: 0.34,
      bumpMap: textures.carbonWeave,
      bumpScale: 0.0045,
      roughnessMap: textures.carbonWeave,
      clearcoat: 0.45,
      clearcoatRoughness: 0.16,
    });
    const pcbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#0D1315"),
      metalness: 0.34,
      roughness: 0.46,
    });
    const hallRingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D4A95A"),
      metalness: 0.92,
      roughness: 0.24,
    });
    const switchHousingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#25272D"),
      metalness: 0.08,
      roughness: 0.26,
      transparent: true,
      opacity: 0.78,
    });
    const switchStemMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#5D9C76"),
      metalness: 0.18,
      roughness: 0.3,
    });
    const alphaWallMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#24252A"),
      metalness: 0.05,
      roughness: 0.56,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.0024,
      clearcoat: 0.08,
      clearcoatRoughness: 0.58,
    });
    const modWallMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1D1E23"),
      metalness: 0.06,
      roughness: 0.54,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.0024,
      clearcoat: 0.08,
      clearcoatRoughness: 0.56,
    });
    const accentWallMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1D1E23"),
      metalness: 0.1,
      roughness: 0.46,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.002,
      clearcoat: 0.12,
      clearcoatRoughness: 0.42,
    });
    const underglowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#EA5A3D"),
      emissive: new THREE.Color("#EA5A3D"),
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    const portMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#9EA2A8"),
      metalness: 0.9,
      roughness: 0.26,
    });
    const darkPortMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#0C0D10"),
      metalness: 0.2,
      roughness: 0.7,
    });
    return {
      caseMat,
      copperStripeMat,
      plateMat,
      plateCarbonMat,
      pcbMat,
      hallRingMat,
      switchHousingMat,
      switchStemMat,
      alphaWallMat,
      modWallMat,
      accentWallMat,
      underglowMat,
      portMat,
      darkPortMat,
    };
  }, [textures]);

  const wordmarkMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createBrandWordmarkTexture("GEARVN", targets.wordmarkColor),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    [targets.wordmarkColor],
  );

  const legendMaterialsByKey = useMemo(() => {
    const map = new Map<string, THREE.MeshPhysicalMaterial[]>();
    const makeTop = (legend: string, bgHex: string, wall: THREE.MeshPhysicalMaterial) => {
      const k = `${legend}__${bgHex}`;
      let pair = map.get(k);
      if (!pair) {
        const topMat = new THREE.MeshPhysicalMaterial({
          map: getKeycapLegendTexture(legend, bgHex),
          roughness: 0.52,
          metalness: 0.05,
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
    const unit = 0.198;
    const gap = 0.02;
    const innerW = 16 * unit;
    const innerD = 5 * unit;
    const keyDepth = unit - gap;

    const geoCache = new Map<string, THREE.BufferGeometry>();
    const items: {
      x: number;
      z: number;
      geo: THREE.BufferGeometry;
      role: "alpha" | "mod" | "accent" | "arrow";
      legend: string;
    }[] = [];

    K65_ROWS.forEach((row, rIdx) => {
      let cursorX = -innerW / 2;
      const z = -innerD / 2 + (rIdx + 0.5) * unit;
      const height = rIdx === 0 ? 0.092 : rIdx === 4 ? 0.086 : 0.08;

      row.keys.forEach((key) => {
        if (key.gapBefore) cursorX += key.gapBefore * unit;
        const keyW = key.u * unit - gap;
        const centerX = cursorX + (key.u * unit) / 2;
        cursorX += key.u * unit;

        const gKey = `${key.u.toFixed(2)}_${rIdx}`;
        let geo = geoCache.get(gKey);
        if (!geo) {
          geo = createSculptedKeycapGeometry(keyW, keyDepth, height, row.slope);
          geoCache.set(gKey, geo);
        }
        items.push({ x: centerX, z, geo, role: key.role, legend: key.legend });
      });
    });

    const bezel = 0.105;
    const outerW = innerW + bezel * 2;
    const outerD = innerD + bezel * 2;
    const topFrameGeo = createBeveledFrameGeometry(
      outerW,
      outerD,
      innerW + 0.024,
      innerD + 0.024,
      0.075,
      0.048,
      0.02,
      0.022,
    );
    const lowerBaseGeo = createRoundedCaseBaseGeometry(
      outerW - 0.008,
      outerD - 0.008,
      0.124,
      0.048,
      0.014,
      0.015,
    );
    // Warm brushed copper continuous pinstripe 1/3 up from bottom around all 4 sides
    const copperStripeGeo = createRoundedCaseBaseGeometry(
      outerW - 0.001,
      outerD - 0.001,
      0.015,
      0.05,
      0.003,
      0.003,
    );

    return { items, innerW, innerD, outerW, outerD, topFrameGeo, lowerBaseGeo, copperStripeGeo };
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
    materials.copperStripeMat.color.lerp(targets.stripeColor, dt);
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
    materials.switchStemMat.color.lerp(targets.switchColor, dt);
    materials.alphaWallMat.color.lerp(new THREE.Color(targets.alphaHex), dt);
    materials.modWallMat.color.lerp(new THREE.Color(targets.modHex), dt);
    materials.accentWallMat.color.lerp(new THREE.Color(targets.accentHex), dt);
    materials.underglowMat.color.lerp(targets.underglowColor, dt);
    materials.underglowMat.emissive.lerp(targets.underglowColor, dt);
    materials.underglowMat.emissiveIntensity = THREE.MathUtils.lerp(
      materials.underglowMat.emissiveIntensity,
      targets.showUnderglow ? 1.35 : 0.0,
      dt,
    );

    smoothExplode.current = THREE.MathUtils.lerp(smoothExplode.current, targetExplode.current, dt);
    const ex = smoothExplode.current;
    if (baseRef.current) baseRef.current.position.y = -0.52 * ex;
    if (pcbRef.current) pcbRef.current.position.y = -0.2 * ex;
    if (plateRef.current) plateRef.current.position.y = 0.12 * ex;
    if (switchRef.current) switchRef.current.position.y = 0.36 * ex;
    if (topBezelRef.current) topBezelRef.current.position.y = 0.52 * ex;
    if (keycapRef.current) keycapRef.current.position.y = 0.78 * ex;

    if (autoSpin && rootRef.current) {
      rootRef.current.rotation.y += delta * 0.24;
    }
  });

  return (
    <group
      ref={rootRef}
      rotation={[0.28, -0.34, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClickMesh?.();
      }}
    >
      {/* Compact 6-deg esports tilt */}
      <group rotation={[0.105, 0, 0]}>
        {/* Layer 1: Rounded CNC Lower Base + Continuous Brushed Copper Pinstripe + Front GEARVN Wordmark + Recessed Rear USB-C */}
        <group ref={baseRef}>
          <mesh
            position={[0, -0.094, 0]}
            geometry={layout.lowerBaseGeo}
            material={materials.caseMat}
          />
          <mesh
            position={[0, -0.088, 0]}
            geometry={layout.copperStripeGeo}
            material={materials.copperStripeMat}
          />
          {/* Subtle etched GEARVN wordmark centered on front lip right above copper pinstripe */}
          <mesh position={[0, -0.056, layout.outerD / 2 + 0.002]} material={wordmarkMat}>
            <planeGeometry args={[0.38, 0.095]} />
          </mesh>
          {/* LED diffuser bar under bottom perimeter (subtle glow only when bright accent is chosen) */}
          <mesh position={[0, -0.15, 0]} material={materials.underglowMat}>
            <boxGeometry args={[layout.outerW - 0.08, 0.012, layout.outerD - 0.08]} />
          </mesh>
          {/* Rear CNC Weight Accent */}
          <mesh position={[0, -0.156, 0.04]} material={materials.copperStripeMat}>
            <boxGeometry args={[layout.outerW * 0.45, 0.012, layout.outerD * 0.26]} />
          </mesh>
          {/* Clean recessed USB-C port at rear-left (no dangling cable) */}
          <mesh
            position={[-layout.outerW * 0.36, -0.068, -layout.outerD / 2 - 0.001]}
            material={materials.portMat}
          >
            <boxGeometry args={[0.125, 0.042, 0.014]} />
          </mesh>
          <mesh
            position={[-layout.outerW * 0.36, -0.068, -layout.outerD / 2 - 0.007]}
            material={materials.darkPortMat}
          >
            <boxGeometry args={[0.095, 0.022, 0.008]} />
          </mesh>
        </group>

        {/* Layer 2: Hall Effect Magnetic Sensor PCB (67 copper rings) */}
        <group ref={pcbRef}>
          <mesh position={[0, -0.02, 0]} material={materials.pcbMat}>
            <boxGeometry args={[layout.innerW + 0.02, 0.018, layout.innerD + 0.02]} />
          </mesh>
          {layout.items.map((item, idx) => (
            <mesh
              key={`he-${idx}`}
              position={[item.x, -0.008, item.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={materials.hallRingMat}
            >
              <ringGeometry args={[0.022, 0.036, 12]} />
            </mesh>
          ))}
        </group>

        {/* Layer 3: Top-Mount Plate */}
        <group ref={plateRef}>
          <mesh
            position={[0, 0.012, 0]}
            material={targets.isCarbonPlate ? materials.plateCarbonMat : materials.plateMat}
          >
            <boxGeometry args={[layout.innerW + 0.03, 0.018, layout.innerD + 0.03]} />
          </mesh>
        </group>

        {/* Layer 4: 67 Hall Effect Magnetic Switches & Cylindrical Stems */}
        <group ref={switchRef}>
          {layout.items.map((item, idx) => (
            <group key={`k65sw-${idx}`} position={[item.x, 0.046, item.z]}>
              <mesh material={materials.switchHousingMat}>
                <boxGeometry args={[0.112, 0.048, 0.112]} />
              </mesh>
              <mesh position={[0, 0.034, 0]} material={materials.switchStemMat}>
                <cylinderGeometry args={[0.028, 0.028, 0.03, 14]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Layer 5: Beveled CNC 65% Top Frame (Strictly NO F-row, NO Knob) */}
        <group ref={topBezelRef}>
          <mesh position={[0, 0.014, 0]} geometry={layout.topFrameGeo} material={materials.caseMat} />
        </group>

        {/* Layer 6: All 67 Sculpted Cherry Keycaps with Auto-Contrast Legends */}
        <group ref={keycapRef}>
          {layout.items.map((item, idx) => {
            const isHighlighted = item.role === "accent" || item.role === "arrow";
            const bgHex = isHighlighted
              ? targets.accentHex
              : item.role === "mod"
                ? targets.modHex
                : targets.alphaHex;
            const wallMat = isHighlighted
              ? materials.accentWallMat
              : item.role === "mod"
                ? materials.modWallMat
                : materials.alphaWallMat;
            const mats = legendMaterialsByKey.makeTop(item.legend, bgHex, wallMat);
            return (
              <mesh
                key={`k65kc-${idx}`}
                position={[item.x, 0.068, item.z]}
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
