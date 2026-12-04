"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createRoundedRectShape,
  parsePbrMeta,
} from "@/components/three/keyboard-common";
import {
  createBrandWordmarkTexture,
  getProceduralTextures,
} from "@/components/three/studio-environment";
import type { ProceduralModelProps } from "@/components/three/Arc01ProceduralModel";

// Smooth teardrop contour closing cleanly to 0 width at both heel (u=0) and nose (u=1)
function mouseHalfWidth(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  if (clamped === 0 || clamped === 1) return 0;
  // Base elliptical teardrop closed cleanly at both poles with fuller rounded nose
  const baseEnv = Math.pow(Math.sin(Math.PI * clamped), 0.64);
  // Subtle ergonomic waist pinch around u ~ 0.56 and palm flare around u ~ 0.32
  const palmFlare = 0.088 * Math.exp(-Math.pow((clamped - 0.31) / 0.16, 2));
  const waistPinch = -0.058 * Math.exp(-Math.pow((clamped - 0.56) / 0.13, 2));
  const noseRoundness = 0.042 * Math.exp(-Math.pow((clamped - 0.85) / 0.13, 2));
  return Math.max(0, (0.575 + palmFlare + waistPinch + noseRoundness) * baseEnv);
}

// Continuous smooth ergonomic dorsal arch peaking behind mid-palm (u ~ 0.34)
function mouseDorsalSpineHeight(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  const frontLift = 0.05 + 0.425 * Math.sin(Math.PI * Math.pow(clamped, 0.72));
  const rearTuck = 0.028 * Math.exp(-Math.pow((clamped - 0.18) / 0.14, 2));
  return Math.max(0.046, frontLift + rearTuck);
}

function mouseEdgeFloorHeight(u: number): number {
  // Clean undercut lip staying smoothly below spine height even at heel & nose poles
  return 0.032 + 0.012 * (1 - Math.sin(Math.PI * u));
}

/**
 * Generates a high-tessellation seamless teardrop/superellipsoid upper shell (`u=0..1`, `v=-1..1`).
 */
function buildMouseUpperShellGeo(): THREE.BufferGeometry {
  const segU = 56;
  const segV = 44;
  const length = 2.34;
  const zMin = -length / 2;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const z = zMin + u * length;
    const hw = mouseHalfWidth(u);
    const spineY = mouseDorsalSpineHeight(u);
    const floorY = mouseEdgeFloorHeight(u);

    for (let iv = 0; iv <= segV; iv++) {
      const vNorm = -1 + (iv / segV) * 2;
      const x = vNorm * hw;
      // Smooth superellipsoid cross-section across width
      const crossProfile = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(vNorm), 2.35)), 0.78);
      let y = floorY + (spineY - floorY) * crossProfile;

      // Ultra-subtle twin front comfort dish grooves along left/right click index paths
      if (u > 0.56 && Math.abs(vNorm) > 0.14) {
        const fingerCenter = vNorm < 0 ? -0.46 : 0.46;
        const fd = Math.abs(vNorm - fingerCenter) / 0.38;
        const uWeight = Math.sin(Math.min(1, (u - 0.56) / 0.42) * Math.PI);
        y -= Math.max(0, 1 - fd * fd) * 0.014 * uWeight;
      }

      // Crisp micro-chamfered center parting crease + oval scroll cavity
      const isScrollWell = u >= 0.65 && u <= 0.87 && Math.abs(vNorm) < 0.155;
      if (isScrollWell) {
        const rx = (Math.abs(vNorm) / 0.155) ** 2;
        const rz = ((u - 0.76) / 0.11) ** 2;
        const radial = Math.min(1, rx + rz);
        if (radial < 1) {
          y -= (1 - radial) * 0.085;
        }
      } else if (u > 0.54 && Math.abs(vNorm) < 0.025) {
        // Fine LMB / RMB center click gap crease
        y -= (1 - Math.abs(vNorm) / 0.025) * 0.018;
      }

      positions.push(x, y, z);
      uvs.push(iv / segV, u);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = iu * stride + (iv + 1);
      const d = (iu + 1) * stride + (iv + 1);
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates matching smooth contoured bottom hull (`carbonWeave` visible in bottom/exploded shots).
 */
function buildMouseLowerHullGeo(): THREE.ExtrudeGeometry {
  const length = 2.3;
  const zMin = -length / 2;
  const shape = new THREE.Shape();
  const steps = 48;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = mouseHalfWidth(u) * 0.96;
    const z = zMin + u * length;
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const x = -mouseHalfWidth(u) * 0.96;
    const z = zMin + u * length;
    shape.lineTo(x, z);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Creates curved crescent-shaped PTFE skate pad matching 03-bottom-macro.webp.
 */
function createCrescentSkateGeo(radius = 0.42, spanRad = 1.65, width = 0.13): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const rOuter = radius;
  const rInner = radius - width;
  shape.absarc(0, 0, rOuter, -spanRad / 2, spanRad / 2, false);
  shape.absarc(0, 0, rInner, spanRad / 2, -spanRad / 2, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

export function M1MouseProceduralModel({
  selected,
  primaryHex,
  accentHex,
  explodeFactor = 0,
  onClickMesh,
  autoSpin = false,
}: ProceduralModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const wheelRef = useRef<THREE.Group>(null);
  const wheelSpin = useRef(0);
  const smoothExplode = useRef(explodeFactor);
  const targetExplode = useRef(explodeFactor);
  targetExplode.current = explodeFactor;

  const skatesRef = useRef<THREE.Group>(null);
  const baseRef = useRef<THREE.Group>(null);
  const pcbRef = useRef<THREE.Group>(null);
  const shellRef = useRef<THREE.Group>(null);
  const wheelGrpRef = useRef<THREE.Group>(null);
  const sideBtnsRef = useRef<THREE.Group>(null);

  const textures = useMemo(() => getProceduralTextures(), []);

  const targets = useMemo(() => {
    const shellOpt = selected?.shellFinish;
    const shellPbr = parsePbrMeta(shellOpt?.pbrMaterialJson);
    const wheelOpt = selected?.scrollWheel;
    const sideOpt = selected?.sideButtons;
    const feetOpt = selected?.gripFeet;
    const feetPbr = parsePbrMeta(feetOpt?.pbrMaterialJson);

    const shellHex = shellOpt?.swatchHex || primaryHex || "#202126";
    const isLightShell =
      shellOpt?.code === "ms-s-chalk" || shellHex.toUpperCase() === "#EAE5DC" || shellHex.toUpperCase() === "#ECE8DF";
    const isTitaniumMagShell = shellOpt?.code === "ms-s-titanium";

    const isGlassFeet = feetPbr.feet === "glass" || feetOpt?.code?.includes("glass");
    const wheelHex =
      wheelOpt?.code === "ms-w-vermilion"
        ? "#C4251E"
        : wheelOpt?.swatchHex || accentHex || "#C4251E";

    return {
      shellColor: new THREE.Color(shellHex),
      // Silky Soft-touch Matte finish matching 01-carbon.webp & 02-chalk.webp
      shellMetalness: isTitaniumMagShell ? 0.65 : typeof shellPbr.metalness === "number" ? Math.min(shellPbr.metalness, 0.14) : 0.06,
      shellRoughness: isTitaniumMagShell ? 0.34 : 0.56,
      shellClearcoat: isTitaniumMagShell ? 0.18 : 0.04,
      wheelColor: new THREE.Color(wheelHex),
      sideColor: new THREE.Color(
        sideOpt?.swatchHex || (isLightShell ? "#D8D3CA" : "#16171C"),
      ),
      feetColor: new THREE.Color(isGlassFeet ? "#7EB2E6" : "#EFECE6"),
      feetMetalness: isGlassFeet ? 0.35 : 0.04,
      feetRoughness: isGlassFeet ? 0.14 : 0.32,
      logoColor: isLightShell ? "#6D6A64" : "#8F9299",
    };
  }, [accentHex, primaryHex, selected]);

  const materials = useMemo(() => {
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#202126"),
      metalness: 0.06,
      roughness: 0.56,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.0011,
      clearcoat: 0.04,
      clearcoatRoughness: 0.45,
      side: THREE.DoubleSide,
    });
    const creaseMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#0C0D10"),
      metalness: 0.1,
      roughness: 0.85,
    });
    const lowerCarbonMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#18191E"),
      metalness: 0.28,
      roughness: 0.38,
      bumpMap: textures.carbonWeave,
      bumpScale: 0.004,
      roughnessMap: textures.carbonWeave,
      clearcoat: 0.25,
      clearcoatRoughness: 0.28,
    });
    const wheelRingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C4251E"),
      metalness: 0.88,
      roughness: 0.2,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
    });
    const wheelRubberMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#141519"),
      metalness: 0.06,
      roughness: 0.82,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.008,
    });
    const sideBtnMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#16171C"),
      metalness: 0.14,
      roughness: 0.48,
      bumpMap: textures.pbtKeycapBump,
      bumpScale: 0.0012,
      clearcoat: 0.08,
      clearcoatRoughness: 0.35,
    });
    const feetMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#EFECE6"),
      metalness: 0.04,
      roughness: 0.32,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
    });
    const pcbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#0D1512"),
      metalness: 0.28,
      roughness: 0.52,
    });
    const sensorLensMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#B8C8DC"),
      metalness: 0.2,
      roughness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.05,
    });
    const encoderGoldMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D4A95A"),
      metalness: 0.94,
      roughness: 0.22,
    });
    const batteryMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C4C8CE"),
      metalness: 0.88,
      roughness: 0.24,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.002,
    });
    return {
      shellMat,
      creaseMat,
      lowerCarbonMat,
      wheelRingMat,
      wheelRubberMat,
      sideBtnMat,
      feetMat,
      pcbMat,
      sensorLensMat,
      encoderGoldMat,
      batteryMat,
    };
  }, [textures]);

  const brandLogoMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createBrandWordmarkTexture("GEARVN", targets.logoColor),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [targets.logoColor],
  );

  const geos = useMemo(() => {
    const upperGeo = buildMouseUpperShellGeo();
    const lowerHullGeo = buildMouseLowerHullGeo();

    // Capsule / rounded pill shape for side thumb buttons hugging the contoured waist
    const pillShape = createRoundedRectShape(0.29, 0.058, 0.028);
    const sideBtnGeo = new THREE.ExtrudeGeometry(pillShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012,
    });
    sideBtnGeo.rotateY(Math.PI / 2);
    sideBtnGeo.center();

    // Crescent PTFE skates at front nose & rear heel
    const rearSkateGeo = createCrescentSkateGeo(0.41, 1.75, 0.125);
    const frontSkateGeo = createCrescentSkateGeo(0.37, 1.5, 0.115);

    // Curved center LMB/RMB seam tubes sampled along exact dorsal spine height (zero jutting above snout)
    const length = 2.34;
    const zMin = -length / 2;
    const sampleSpinePoint = (u: number, yOffset = -0.008) =>
      new THREE.Vector3(0, mouseDorsalSpineHeight(u) + yOffset, zMin + u * length);
    const frontSeamCurve = new THREE.CatmullRomCurve3(
      [0.84, 0.88, 0.92, 0.955, 0.985].map((u) => sampleSpinePoint(u, -0.006)),
    );
    const rearSeamCurve = new THREE.CatmullRomCurve3(
      [0.54, 0.59, 0.64, 0.675].map((u) => sampleSpinePoint(u, -0.007)),
    );
    const frontSeamGeo = new THREE.TubeGeometry(frontSeamCurve, 20, 0.0038, 6, false);
    const rearSeamGeo = new THREE.TubeGeometry(rearSeamCurve, 12, 0.0036, 6, false);

    // 22 Horizontal grip notches on the rubber scroll wheel tire
    const notchAngles = Array.from({ length: 22 }, (_, i) => (i / 22) * Math.PI * 2);

    return {
      upperGeo,
      lowerHullGeo,
      sideBtnGeo,
      rearSkateGeo,
      frontSkateGeo,
      frontSeamGeo,
      rearSeamGeo,
      notchAngles,
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(1, delta * 9);
    materials.shellMat.color.lerp(targets.shellColor, dt);
    materials.shellMat.metalness = THREE.MathUtils.lerp(
      materials.shellMat.metalness,
      targets.shellMetalness,
      dt,
    );
    materials.shellMat.roughness = THREE.MathUtils.lerp(
      materials.shellMat.roughness,
      targets.shellRoughness,
      dt,
    );
    materials.shellMat.clearcoat = THREE.MathUtils.lerp(
      materials.shellMat.clearcoat,
      targets.shellClearcoat,
      dt,
    );
    materials.wheelRingMat.color.lerp(targets.wheelColor, dt);
    materials.sideBtnMat.color.lerp(targets.sideColor, dt);
    materials.feetMat.color.lerp(targets.feetColor, dt);
    materials.feetMat.metalness = THREE.MathUtils.lerp(
      materials.feetMat.metalness,
      targets.feetMetalness,
      dt,
    );
    materials.feetMat.roughness = THREE.MathUtils.lerp(
      materials.feetMat.roughness,
      targets.feetRoughness,
      dt,
    );

    if (wheelRef.current && wheelSpin.current > 0.001) {
      wheelRef.current.rotation.x += wheelSpin.current * delta * 8;
      wheelSpin.current = THREE.MathUtils.lerp(wheelSpin.current, 0, delta * 5);
    }

    smoothExplode.current = THREE.MathUtils.lerp(smoothExplode.current, targetExplode.current, dt);
    const ex = smoothExplode.current;
    if (skatesRef.current) skatesRef.current.position.y = -0.52 * ex;
    if (baseRef.current) baseRef.current.position.y = -0.28 * ex;
    if (pcbRef.current) pcbRef.current.position.y = -0.04 * ex;
    if (wheelGrpRef.current) wheelGrpRef.current.position.y = 0.24 + 0.34 * ex;
    if (shellRef.current) shellRef.current.position.y = 0.44 * ex;
    if (sideBtnsRef.current) {
      sideBtnsRef.current.position.x = -0.22 * ex;
      sideBtnsRef.current.position.y = 0.26 * ex;
    }

    if (autoSpin && rootRef.current) {
      rootRef.current.rotation.y += delta * 0.25;
    }
  });

  return (
    <group
      ref={rootRef}
      rotation={[0.2, -0.58, 0]}
      scale={1.08}
      onClick={(e) => {
        e.stopPropagation();
        wheelSpin.current = 2.4;
        onClickMesh?.();
      }}
    >
      {/* Layer 1: Milky-White Crescent PTFE Skates (or Blue Glass Skates) */}
      <group ref={skatesRef}>
        <mesh
          position={[0, -0.022, -0.5]}
          rotation={[0, -Math.PI / 2, 0]}
          geometry={geos.rearSkateGeo}
          material={materials.feetMat}
        />
        <mesh
          position={[0, -0.022, 0.56]}
          rotation={[0, Math.PI / 2, 0]}
          geometry={geos.frontSkateGeo}
          material={materials.feetMat}
        />
        <mesh position={[0, -0.022, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={materials.feetMat}>
          <torusGeometry args={[0.125, 0.016, 10, 28]} />
        </mesh>
      </group>

      {/* Layer 2: 2x2 Twill Carbon Fiber Baseplate + PAW3950 Oval Optical Window */}
      <group ref={baseRef}>
        <mesh position={[0, 0.028, 0]} geometry={geos.lowerHullGeo} material={materials.lowerCarbonMat} />
        <mesh position={[0, -0.008, 0.02]} material={materials.creaseMat}>
          <cylinderGeometry args={[0.095, 0.095, 0.02, 24]} />
        </mesh>
        <mesh position={[0, -0.012, 0.02]} material={materials.sensorLensMat}>
          <sphereGeometry args={[0.052, 20, 14]} />
        </mesh>
      </group>

      {/* Layer 3: Esports 8K PCB, PAW3950 Chip, Omron Switches, TTC Encoder & Li-Po Battery */}
      <group ref={pcbRef}>
        <mesh position={[0, 0.055, 0.04]} material={materials.pcbMat}>
          <boxGeometry args={[0.7, 0.022, 1.48]} />
        </mesh>
        <mesh position={[0, 0.078, 0.02]} material={materials.creaseMat}>
          <boxGeometry args={[0.17, 0.036, 0.19]} />
        </mesh>
        <mesh position={[0, 0.105, -0.44]} material={materials.batteryMat}>
          <boxGeometry args={[0.4, 0.064, 0.44]} />
        </mesh>
        {[-0.23, 0.23].map((sx) => (
          <group key={`omron-${sx}`} position={[sx, 0.086, 0.56]}>
            <mesh material={materials.creaseMat}>
              <boxGeometry args={[0.095, 0.042, 0.17]} />
            </mesh>
            <mesh position={[0, 0.03, 0.03]} material={materials.wheelRingMat}>
              <cylinderGeometry args={[0.022, 0.022, 0.022, 12]} />
            </mesh>
          </group>
        ))}
        <mesh position={[-0.14, 0.122, 0.58]} material={materials.encoderGoldMat}>
          <boxGeometry args={[0.048, 0.1, 0.1]} />
        </mesh>
      </group>

      {/* Layer 4: Seamless Silk-Matte Teardrop Shell + Fine LMB/RMB Center Gap + Scroll Recess + GEARVN Rear Decal */}
      <group ref={shellRef}>
        <mesh geometry={geos.upperGeo} material={materials.shellMat} />
        {/* Curved LMB/RMB center click seam ribbons contouring cleanly down to the nose */}
        <mesh geometry={geos.frontSeamGeo} material={materials.creaseMat} />
        <mesh geometry={geos.rearSeamGeo} material={materials.creaseMat} />
        {/* Recessed sloped oval scroll housing liner (positive X rotation tracks downward nose slope) */}
        <mesh position={[0, 0.214, 0.595]} rotation={[0.38, 0, 0]} scale={[0.92, 1, 2.2]} material={materials.creaseMat}>
          <cylinderGeometry args={[0.068, 0.062, 0.024, 24]} />
        </mesh>
        {/* Subtle matte GEARVN wordmark decal laid flat onto rear dorsal shell */}
        <mesh
          position={[-0.22, 0.425, -0.58]}
          rotation={[-1.16, -0.22, -0.18]}
          material={brandLogoMat}
        >
          <planeGeometry args={[0.26, 0.065]} />
        </mesh>
      </group>

      {/* Layer 5: Black Ribbed Rubber Scroll Wheel Sandwiched by Twin Anodized Metallic Rings */}
      <group ref={wheelGrpRef} position={[0, 0.24, 0.6]}>
        <group ref={wheelRef}>
          {/* Black cylindrical core tire */}
          <mesh rotation={[0, 0, Math.PI / 2]} material={materials.wheelRubberMat}>
            <cylinderGeometry args={[0.128, 0.128, 0.058, 36]} />
          </mesh>
          {/* Distinct horizontal grip tread ridges */}
          {geos.notchAngles.map((ang, idx) => (
            <mesh
              key={`notch-${idx}`}
              position={[0, Math.cos(ang) * 0.13, Math.sin(ang) * 0.13]}
              rotation={[ang, 0, 0]}
              material={materials.creaseMat}
            >
              <boxGeometry args={[0.056, 0.012, 0.014]} />
            </mesh>
          ))}
          {/* Twin glossy anodized metallic rings gripping both sides of rubber tire */}
          {[-0.036, 0.036].map((rx) => (
            <mesh
              key={`wring-${rx}`}
              position={[rx, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
              material={materials.wheelRingMat}
            >
              <torusGeometry args={[0.123, 0.011, 14, 36]} />
            </mesh>
          ))}
          <mesh rotation={[0, 0, Math.PI / 2]} material={materials.batteryMat}>
            <cylinderGeometry args={[0.024, 0.024, 0.18, 14]} />
          </mesh>
        </group>
      </group>

      {/* Layer 6: Capsule Pill-Shaped Thumb Buttons Recessed Flush into Left Waist Curve */}
      <group ref={sideBtnsRef}>
        <mesh
          position={[-0.432, 0.175, 0.21]}
          rotation={[0.04, 0.08, -0.24]}
          geometry={geos.sideBtnGeo}
          material={materials.sideBtnMat}
        />
        <mesh
          position={[-0.446, 0.185, -0.11]}
          rotation={[-0.03, -0.1, -0.22]}
          geometry={geos.sideBtnGeo}
          material={materials.sideBtnMat}
        />
      </group>
    </group>
  );
}
