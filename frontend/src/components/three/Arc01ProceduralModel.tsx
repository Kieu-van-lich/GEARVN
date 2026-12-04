"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CustomComponentOptionDto } from "@/lib/types";
import { parsePbrMeta, createRoundedRectShape } from "@/components/three/keyboard-common";
import { getProceduralTextures } from "@/components/three/studio-environment";

export interface ProceduralModelProps {
  selected?: Record<string, CustomComponentOptionDto | undefined>;
  primaryHex?: string;
  accentHex?: string;
  explodeFactor?: number;
  onClickMesh?: () => void;
  autoSpin?: boolean;
}

function createChamferBlockGeo(w: number, h: number, d: number): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(w, h, Math.min(w, h) * 0.18);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  geo.center();
  return geo;
}

interface EarcupRefs {
  cushion: React.RefObject<THREE.Group | null>;
  baffle: React.RefObject<THREE.Group | null>;
  driver: React.RefObject<THREE.Group | null>;
  housing: React.RefObject<THREE.Group | null>;
  waveguide: React.RefObject<THREE.Group | null>;
  grille: React.RefObject<THREE.Group | null>;
}

function Arc01DetailedEarcup({
  titaniumMat,
  rodAlloyMat,
  accentRingMat,
  lambskinMat,
  acousticGrilleMat,
  berylliumDomeMat,
  copperCoilMat,
  darkChassisMat,
  hasControls,
  explodeValRef,
}: {
  titaniumMat: THREE.Material;
  rodAlloyMat: THREE.Material;
  accentRingMat: THREE.Material;
  lambskinMat: THREE.Material;
  acousticGrilleMat: THREE.Material;
  berylliumDomeMat: THREE.Material;
  copperCoilMat: THREE.Material;
  darkChassisMat: THREE.Material;
  hasControls: boolean;
  explodeValRef: React.MutableRefObject<number>;
}) {
  const refs: EarcupRefs = {
    cushion: useRef<THREE.Group>(null),
    baffle: useRef<THREE.Group>(null),
    driver: useRef<THREE.Group>(null),
    housing: useRef<THREE.Group>(null),
    waveguide: useRef<THREE.Group>(null),
    grille: useRef<THREE.Group>(null),
  };

  const geos = useMemo(() => {
    const cushionPts = [
      new THREE.Vector2(0.89, -0.02),
      new THREE.Vector2(0.955, -0.06),
      new THREE.Vector2(0.98, -0.17),
      new THREE.Vector2(0.955, -0.31),
      new THREE.Vector2(0.87, -0.41),
      new THREE.Vector2(0.73, -0.445),
      new THREE.Vector2(0.58, -0.41),
      new THREE.Vector2(0.5, -0.28),
      new THREE.Vector2(0.5, -0.05),
      new THREE.Vector2(0.89, -0.02),
    ];
    const cushionGeo = new THREE.LatheGeometry(cushionPts, 72);

    const housingPts = [
      new THREE.Vector2(0.88, -0.02),
      new THREE.Vector2(0.94, 0.02),
      new THREE.Vector2(0.955, 0.06),
      new THREE.Vector2(0.955, 0.25),
      new THREE.Vector2(0.91, 0.32),
      new THREE.Vector2(0.76, 0.325),
      new THREE.Vector2(0.74, 0.23),
      new THREE.Vector2(0.85, 0.21),
      new THREE.Vector2(0.88, -0.02),
    ];
    const housingGeo = new THREE.LatheGeometry(housingPts, 80);

    const ringPts = [
      new THREE.Vector2(0.765, 0.324),
      new THREE.Vector2(0.725, 0.332),
      new THREE.Vector2(0.585, 0.232),
      new THREE.Vector2(0.56, 0.228),
      new THREE.Vector2(0.56, 0.205),
      new THREE.Vector2(0.755, 0.225),
      new THREE.Vector2(0.765, 0.324),
    ];
    const ringGeo = new THREE.LatheGeometry(ringPts, 80);

    const domeGeo = new THREE.SphereGeometry(0.36, 48, 24, 0, Math.PI * 2, 0, 0.65);

    return { cushionGeo, housingGeo, ringGeo, domeGeo };
  }, []);

  const vents = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return [Math.cos(a) * 0.71, -0.015, Math.sin(a) * 0.71] as [number, number, number];
      }),
    [],
  );

  const guideMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: 0xd84a2e,
        transparent: true,
        opacity: 0,
      }),
    [],
  );

  const guideLines = useMemo(() => {
    const pts: [number, number][] = [
      [0, 0.62],
      [0, -0.62],
      [0.62, 0],
      [-0.62, 0],
    ];
    return pts.map(([lx, lz]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(lx, -0.65, lz),
        new THREE.Vector3(lx, 0.9, lz),
      ]);
      return new THREE.Line(geo, guideMat);
    });
  }, [guideMat]);

  useFrame(() => {
    const e = explodeValRef.current;
    if (refs.cushion.current) refs.cushion.current.position.y = -0.52 * e;
    if (refs.baffle.current) refs.baffle.current.position.y = -0.26 * e;
    if (refs.driver.current) refs.driver.current.position.y = -0.02 * e;
    if (refs.housing.current) refs.housing.current.position.y = 0.26 * e;
    if (refs.waveguide.current) refs.waveguide.current.position.y = 0.56 * e;
    if (refs.grille.current) refs.grille.current.position.y = 0.78 * e;
    guideMat.opacity = e > 0.08 ? e * 0.34 : 0;
  });

  return (
    <group>
      {/* CAD Exploded Axial Guide Rails */}
      {guideLines.map((lineObj, idx) => (
        <primitive key={idx} object={lineObj} />
      ))}

      {/* Layer 1: Lambskin Cushion + Lip Seam */}
      <group ref={refs.cushion}>
        <mesh geometry={geos.cushionGeo} material={lambskinMat} />
        <mesh position={[0, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]} material={darkChassisMat}>
          <torusGeometry args={[0.915, 0.012, 12, 64]} />
        </mesh>
      </group>

      {/* Layer 2: Acoustic Baffle Plate & 12 Radial Vents */}
      <group ref={refs.baffle}>
        <mesh position={[0, -0.015, 0]} material={darkChassisMat}>
          <cylinderGeometry args={[0.88, 0.88, 0.035, 64]} />
        </mesh>
        <mesh position={[0, -0.018, 0]} material={acousticGrilleMat}>
          <cylinderGeometry args={[0.52, 0.52, 0.04, 48]} />
        </mesh>
        {vents.map((pos, idx) => (
          <mesh key={idx} position={pos} material={rodAlloyMat}>
            <cylinderGeometry args={[0.038, 0.038, 0.045, 16]} />
          </mesh>
        ))}
      </group>

      {/* Layer 3: 50mm Beryllium Dome Driver & Copper Voice Coil */}
      <group ref={refs.driver}>
        <mesh
          geometry={geos.domeGeo}
          material={berylliumDomeMat}
          scale={[1, 0.55, 1]}
          rotation={[Math.PI, 0, 0]}
          position={[0, 0.09, 0]}
        />
        <mesh
          geometry={geos.domeGeo}
          material={berylliumDomeMat}
          scale={[0.95, 0.45, 0.95]}
          position={[0, 0.04, 0]}
        />
        <mesh position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]} material={darkChassisMat}>
          <torusGeometry args={[0.39, 0.045, 20, 64]} />
        </mesh>
        <mesh position={[0, 0.12, 0]} material={copperCoilMat}>
          <cylinderGeometry args={[0.28, 0.28, 0.13, 48, 1, true]} />
        </mesh>
        <mesh position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]} material={rodAlloyMat}>
          <torusGeometry args={[0.48, 0.055, 20, 64]} />
        </mesh>
      </group>

      {/* Layer 4: CNC Brushed Titanium Grade-5 Housing */}
      <group ref={refs.housing}>
        <mesh geometry={geos.housingGeo} material={titaniumMat} />
        {hasControls && (
          <mesh
            position={[-0.66, 0.15, -0.69]}
            rotation={[Math.PI / 4, 0, Math.PI / 4]}
            material={accentRingMat}
          >
            <cylinderGeometry args={[0.085, 0.085, 0.075, 28]} />
          </mesh>
        )}
        <mesh position={[-0.92, 0.12, 0]} rotation={[0, 0, Math.PI / 2]} material={rodAlloyMat}>
          <cylinderGeometry args={[0.065, 0.075, 0.1, 24]} />
        </mesh>
      </group>

      {/* Layer 5: Anodized Flared Waveguide Ring */}
      <group ref={refs.waveguide}>
        <mesh geometry={geos.ringGeo} material={accentRingMat} />
      </group>

      {/* Layer 6: Woven Stainless Open-Axis Acoustic Grille */}
      <group ref={refs.grille}>
        <mesh position={[0, 0.222, 0]} material={acousticGrilleMat}>
          <cylinderGeometry args={[0.575, 0.575, 0.024, 64]} />
        </mesh>
        <mesh position={[0, 0.234, 0]} rotation={[Math.PI / 2, 0, 0]} material={darkChassisMat}>
          <torusGeometry args={[0.572, 0.011, 14, 64]} />
        </mesh>
      </group>
    </group>
  );
}

export function Arc01ProceduralModel({
  selected,
  primaryHex,
  accentHex,
  explodeFactor = 0,
  onClickMesh,
  autoSpin = false,
}: ProceduralModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bandRef = useRef<THREE.Group>(null);
  const targetExplodeRef = useRef(explodeFactor);
  targetExplodeRef.current = explodeFactor;
  const smoothExplodeRef = useRef(explodeFactor);

  const textures = useMemo(() => getProceduralTextures(), []);

  const materials = useMemo(() => {
    const titaniumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(primaryHex || "#4E4C49"),
      metalness: 0.9,
      roughness: 0.25,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0035,
      roughnessMap: textures.brushedMetal,
      clearcoat: 0.18,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    });
    const rodAlloyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#B8B8B2"),
      metalness: 0.94,
      roughness: 0.2,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.002,
    });
    const accentRingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentHex || "#D84A2E"),
      metalness: 0.84,
      roughness: 0.24,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0025,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
    });
    const lambskinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1A1B1F"),
      metalness: 0.04,
      roughness: 0.74,
      bumpMap: textures.leatherBump,
      bumpScale: 0.007,
      clearcoat: 0.08,
      clearcoatRoughness: 0.65,
      side: THREE.DoubleSide,
    });
    const acousticGrilleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#34363D"),
      metalness: 0.85,
      roughness: 0.36,
      bumpMap: textures.acousticMesh,
      bumpScale: 0.018,
      roughnessMap: textures.acousticMesh,
    });
    const berylliumDomeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D8DCE3"),
      metalness: 0.98,
      roughness: 0.11,
      clearcoat: 0.6,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
    });
    const copperCoilMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#C9522B"),
      metalness: 0.92,
      roughness: 0.24,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.006,
    });
    const darkChassisMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#17181B"),
      metalness: 0.72,
      roughness: 0.44,
      side: THREE.DoubleSide,
    });
    return {
      titaniumMat,
      rodAlloyMat,
      accentRingMat,
      lambskinMat,
      acousticGrilleMat,
      berylliumDomeMat,
      copperCoilMat,
      darkChassisMat,
    };
  }, [accentHex, primaryHex, textures]);

  const targets = useMemo(() => {
    const metalOpt = selected?.metalFinish;
    const metalPbr = parsePbrMeta(metalOpt?.pbrMaterialJson);
    const ringOpt = selected?.waveguideRing;
    const ringPbr = parsePbrMeta(ringOpt?.pbrMaterialJson);
    const earOpt = selected?.earpadLeather;

    const ringHex =
      (typeof ringPbr.ringColor === "string" && ringPbr.ringColor) ||
      ringOpt?.swatchHex ||
      accentHex ||
      "#D84A2E";

    return {
      metalColor: new THREE.Color(metalOpt?.swatchHex || primaryHex || "#4E4C49"),
      metalness: typeof metalPbr.metalness === "number" ? metalPbr.metalness : 0.9,
      roughness: typeof metalPbr.roughness === "number" ? metalPbr.roughness : 0.25,
      ringColor: new THREE.Color(ringHex),
      leatherColor: new THREE.Color(earOpt?.swatchHex || "#1A1B1F"),
      coilColor: new THREE.Color(ringHex),
    };
  }, [accentHex, primaryHex, selected]);

  const { rodGeos, canopyGeo, stitchGeos, upperClampGeo, lowerBlockGeo } = useMemo(() => {
    const rGeos = [-0.135, 0.135].map((zOff) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.23, 0.48, zOff),
        new THREE.Vector3(-1.24, 0.88, zOff),
        new THREE.Vector3(-0.98, 1.46, zOff),
        new THREE.Vector3(0.0, 1.86, zOff),
        new THREE.Vector3(0.98, 1.46, zOff),
        new THREE.Vector3(1.24, 0.88, zOff),
        new THREE.Vector3(1.23, 0.48, zOff),
      ]);
      return new THREE.TubeGeometry(curve, 84, 0.033, 18, false);
    });

    const canopyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.14, 0.9, 0),
      new THREE.Vector3(-0.9, 1.35, 0),
      new THREE.Vector3(0.0, 1.67, 0),
      new THREE.Vector3(0.9, 1.35, 0),
      new THREE.Vector3(1.14, 0.9, 0),
    ]);
    const shape = new THREE.Shape();
    const t = 0.042;
    const w = 0.185;
    shape.moveTo(-t, -w + 0.02);
    shape.quadraticCurveTo(-t, -w, 0, -w);
    shape.quadraticCurveTo(t, -w, t, -w + 0.02);
    shape.lineTo(t, w - 0.02);
    shape.quadraticCurveTo(t, w, 0, w);
    shape.quadraticCurveTo(-t, w, -t, w - 0.02);
    shape.closePath();

    const cGeo = new THREE.ExtrudeGeometry(shape, {
      extrudePath: canopyCurve,
      steps: 60,
      bevelEnabled: false,
    });

    const sGeos = [-0.172, 0.172].map((zPiping) => {
      const pCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.13, 0.91, zPiping),
        new THREE.Vector3(-0.89, 1.355, zPiping),
        new THREE.Vector3(0.0, 1.675, zPiping),
        new THREE.Vector3(0.89, 1.355, zPiping),
        new THREE.Vector3(1.13, 0.91, zPiping),
      ]);
      return new THREE.TubeGeometry(pCurve, 56, 0.008, 8, false);
    });

    const uGeo = createChamferBlockGeo(0.14, 0.17, 0.41);
    const lGeo = createChamferBlockGeo(0.16, 0.26, 0.39);

    return {
      rodGeos: rGeos,
      canopyGeo: cGeo,
      stitchGeos: sGeos,
      upperClampGeo: uGeo,
      lowerBlockGeo: lGeo,
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(1, delta * 9);
    materials.titaniumMat.color.lerp(targets.metalColor, dt);
    materials.titaniumMat.metalness = THREE.MathUtils.lerp(
      materials.titaniumMat.metalness,
      targets.metalness,
      dt,
    );
    materials.titaniumMat.roughness = THREE.MathUtils.lerp(
      materials.titaniumMat.roughness,
      targets.roughness,
      dt,
    );
    materials.accentRingMat.color.lerp(targets.ringColor, dt);
    materials.lambskinMat.color.lerp(targets.leatherColor, dt);
    materials.copperCoilMat.color.lerp(targets.coilColor, dt);

    smoothExplodeRef.current = THREE.MathUtils.lerp(
      smoothExplodeRef.current,
      targetExplodeRef.current,
      dt,
    );
    if (bandRef.current) {
      bandRef.current.position.y = smoothExplodeRef.current * 0.24;
    }
    if (autoSpin && rootRef.current) {
      rootRef.current.rotation.y += delta * 0.24;
    }
  });

  return (
    <group
      ref={rootRef}
      position={[0, -0.34, 0]}
      scale={0.95}
      rotation={[0.1, -0.45, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClickMesh?.();
      }}
    >
      {/* Twin Rods + Lambskin Stitched Canopy + CNC Clamps */}
      <group ref={bandRef}>
        {rodGeos.map((geo, idx) => (
          <mesh key={`rod-${idx}`} geometry={geo} material={materials.rodAlloyMat} />
        ))}
        <mesh geometry={canopyGeo} material={materials.lambskinMat} />
        {stitchGeos.map((geo, idx) => (
          <mesh key={`stitch-${idx}`} geometry={geo} material={materials.darkChassisMat} />
        ))}

        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh
              position={[side * 1.18, 0.9, 0]}
              rotation={[0, 0, -side * 0.24]}
              geometry={upperClampGeo}
              material={materials.titaniumMat}
            />
            <mesh
              position={[side * 1.18, 0.9, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.accentRingMat}
            >
              <cylinderGeometry args={[0.022, 0.022, 0.45, 16]} />
            </mesh>
            <mesh
              position={[side * 1.22, 0.52, 0]}
              rotation={[0, 0, side * 0.08]}
              geometry={lowerBlockGeo}
              material={materials.titaniumMat}
            />
          </group>
        ))}
      </group>

      {/* Left Earcup Assembly */}
      <group position={[-1.1, -0.34, 0]} rotation={[0, 0.14, 0.165]}>
        <group rotation={[0, 0, Math.PI / 2]}>
          <Arc01DetailedEarcup
            titaniumMat={materials.titaniumMat}
            rodAlloyMat={materials.rodAlloyMat}
            accentRingMat={materials.accentRingMat}
            lambskinMat={materials.lambskinMat}
            acousticGrilleMat={materials.acousticGrilleMat}
            berylliumDomeMat={materials.berylliumDomeMat}
            copperCoilMat={materials.copperCoilMat}
            darkChassisMat={materials.darkChassisMat}
            hasControls={false}
            explodeValRef={smoothExplodeRef}
          />
        </group>
      </group>

      {/* Right Earcup Assembly */}
      <group position={[1.1, -0.34, 0]} rotation={[0, -0.14, -0.165]}>
        <group rotation={[0, 0, -Math.PI / 2]}>
          <Arc01DetailedEarcup
            titaniumMat={materials.titaniumMat}
            rodAlloyMat={materials.rodAlloyMat}
            accentRingMat={materials.accentRingMat}
            lambskinMat={materials.lambskinMat}
            acousticGrilleMat={materials.acousticGrilleMat}
            berylliumDomeMat={materials.berylliumDomeMat}
            copperCoilMat={materials.copperCoilMat}
            darkChassisMat={materials.darkChassisMat}
            hasControls={true}
            explodeValRef={smoothExplodeRef}
          />
        </group>
      </group>
    </group>
  );
}
