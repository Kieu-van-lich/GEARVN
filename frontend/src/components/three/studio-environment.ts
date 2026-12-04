"use client";

import React, { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

export interface ProceduralTexturePack {
  brushedMetal: THREE.CanvasTexture;
  acousticMesh: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  pbtKeycapBump: THREE.CanvasTexture;
  carbonWeave: THREE.CanvasTexture;
}

let cachedPack: ProceduralTexturePack | null = null;
const legendCache = new Map<string, THREE.CanvasTexture>();
const wordmarkCache = new Map<string, THREE.CanvasTexture>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [36, 37, 42];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function getContrastLegendHex(bgHex: string): string {
  const [r, g, b] = hexToRgb(bgHex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.56 ? "#24252A" : "#EBE7DF";
}

export function getKeycapLegendTexture(
  legend: string,
  bgHex: string,
): THREE.CanvasTexture {
  const normBg = bgHex.toUpperCase();
  const cacheKey = `${legend}__${normBg}`;
  const existing = legendCache.get(cacheKey);
  if (existing) return existing;

  const fgHex = getContrastLegendHex(normBg);
  const tex = createKeycapLegendTexture(legend, fgHex, normBg);
  legendCache.set(cacheKey, tex);
  return tex;
}

export function createBrandWordmarkTexture(
  text: string,
  colorHex: string,
): THREE.CanvasTexture {
  const cacheKey = `${text}__${colorHex.toUpperCase()}`;
  const existing = wordmarkCache.get(cacheKey);
  if (existing) return existing;

  const [canvas, ctx] = createCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = colorHex;
  ctx.font = "600 22px 'Inter', system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Manual wide letter-spacing for crisp engraved CNC look
  const chars = text.split("");
  const tracking = 10;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalW =
    widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * tracking;
  let cursorX = (256 - totalW) / 2;
  chars.forEach((ch, idx) => {
    const w = widths[idx];
    ctx.fillText(ch, cursorX + w / 2, 33);
    cursorX += w + tracking;
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  wordmarkCache.set(cacheKey, tex);
  return tex;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable for procedural textures.");
  }
  return [canvas, ctx];
}

// Deterministic PRNG so micro-textures remain visually consistent across renders
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getProceduralTextures(): ProceduralTexturePack {
  if (cachedPack) return cachedPack;

  const rand = mulberry32(20260401);

  // 1. Brushed Anodized Metal Texture (512x512 lathe/CNC micro-grooves)
  const [metalCanvas, mCtx] = createCanvas(512, 512);
  mCtx.fillStyle = "#808080";
  mCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y++) {
    const v = 115 + Math.floor(rand() * 28);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 420; i++) {
    const y = rand() * 512;
    const alpha = 0.05 + rand() * 0.12;
    mCtx.strokeStyle =
      rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    mCtx.lineWidth = 0.7 + rand() * 1.1;
    mCtx.beginPath();
    mCtx.moveTo(0, y);
    mCtx.lineTo(512, y);
    mCtx.stroke();
  }
  const brushedMetal = new THREE.CanvasTexture(metalCanvas);
  brushedMetal.wrapS = THREE.RepeatWrapping;
  brushedMetal.wrapT = THREE.RepeatWrapping;
  brushedMetal.repeat.set(2, 2);

  // 2. Woven Stainless Acoustic Micro-Grille Texture (512x512)
  const [meshCanvas, gCtx] = createCanvas(512, 512);
  gCtx.fillStyle = "#18181A";
  gCtx.fillRect(0, 0, 512, 512);

  const step = 16;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const grad = gCtx.createRadialGradient(
        x + step * 0.5,
        y + step * 0.5,
        1,
        x + step * 0.5,
        y + step * 0.5,
        step * 0.52,
      );
      grad.addColorStop(0, "#101012");
      grad.addColorStop(0.55, "#2A2A2E");
      grad.addColorStop(0.82, "#C8C8CE");
      grad.addColorStop(1, "#75757A");
      gCtx.fillStyle = grad;
      gCtx.fillRect(x, y, step, step);
    }
  }
  const acousticMesh = new THREE.CanvasTexture(meshCanvas);
  acousticMesh.wrapS = THREE.RepeatWrapping;
  acousticMesh.wrapT = THREE.RepeatWrapping;
  acousticMesh.repeat.set(6, 6);

  // 3. Full-Grain Italian Lambskin Bump Texture (256x256)
  const [leatherCanvas, lCtx] = createCanvas(256, 256);
  lCtx.fillStyle = "#7C7C7C";
  lCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.8 + rand() * 2.1;
    const shade = 105 + Math.floor(rand() * 48);
    lCtx.fillStyle = `rgba(${shade},${shade},${shade},0.38)`;
    lCtx.beginPath();
    lCtx.arc(x, y, r, 0, Math.PI * 2);
    lCtx.fill();
  }
  const leatherBump = new THREE.CanvasTexture(leatherCanvas);
  leatherBump.wrapS = THREE.RepeatWrapping;
  leatherBump.wrapT = THREE.RepeatWrapping;
  leatherBump.repeat.set(5, 5);

  // 4. PBT Matte Keycap Pebble Micro-Grain (256x256)
  const [pbtCanvas, pCtx] = createCanvas(256, 256);
  pCtx.fillStyle = "#808080";
  pCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const sz = 0.8 + rand() * 1.4;
    const shade = 108 + Math.floor(rand() * 44);
    pCtx.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
    pCtx.fillRect(x, y, sz, sz);
  }
  const pbtKeycapBump = new THREE.CanvasTexture(pbtCanvas);
  pbtKeycapBump.wrapS = THREE.RepeatWrapping;
  pbtKeycapBump.wrapT = THREE.RepeatWrapping;
  pbtKeycapBump.repeat.set(2, 2);

  // 5. 2x2 Twill Carbon Fiber Weave (256x256)
  const [carbonCanvas, cCtx] = createCanvas(256, 256);
  cCtx.fillStyle = "#2A2C32";
  cCtx.fillRect(0, 0, 256, 256);

  const cell = 16;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const ix = (x / cell) | 0;
      const iy = (y / cell) | 0;
      const diag = (ix + iy) % 4;
      const isWarp = diag < 2;
      const grad = isWarp
        ? cCtx.createLinearGradient(x, y, x + cell, y)
        : cCtx.createLinearGradient(x, y, x, y + cell);
      grad.addColorStop(0, "#1E2026");
      grad.addColorStop(0.5, isWarp ? "#9A9FA8" : "#646972");
      grad.addColorStop(1, "#1E2026");
      cCtx.fillStyle = grad;
      cCtx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }
  const carbonWeave = new THREE.CanvasTexture(carbonCanvas);
  carbonWeave.wrapS = THREE.RepeatWrapping;
  carbonWeave.wrapT = THREE.RepeatWrapping;
  carbonWeave.repeat.set(4, 4);

  cachedPack = {
    brushedMetal,
    acousticMesh,
    leatherBump,
    pbtKeycapBump,
    carbonWeave,
  };
  return cachedPack;
}

export function createKeycapLegendTexture(
  label: string,
  fgHex: string,
  bgHex: string,
): THREE.CanvasTexture {
  const cacheKey = `${label}|${fgHex.toUpperCase()}|${bgHex.toUpperCase()}`;
  const existing = legendCache.get(cacheKey);
  if (existing) return existing;

  const [canvas, ctx] = createCanvas(128, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle sculpted dish vignette fading cleanly to exact bgHex at edges for ClampToEdge wide keys
  const grad = ctx.createRadialGradient(64, 58, 12, 64, 64, 54);
  grad.addColorStop(0, "rgba(255,255,255,0.045)");
  grad.addColorStop(0.7, "rgba(0,0,0,0.06)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  if (label.length > 0) {
    ctx.fillStyle = fgHex;
    const lines = label.split("\n");
    if (lines.length === 2) {
      // Two-tier keycap legend (number row & punctuation like "!\n1", "{\n[")
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = "600 24px 'Inter', system-ui, sans-serif";
      ctx.fillText(lines[0], 26, 20);
      ctx.font = "600 26px 'Inter', system-ui, sans-serif";
      ctx.fillText(lines[1], 26, 56);
    } else if (label === "←" || label === "↑" || label === "↓" || label === "→") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 40px 'Inter', system-ui, sans-serif";
      ctx.fillText(label, 64, 64);
    } else if (label.length === 1) {
      // Standard alpha legend top-left aligned like Cherry PBT double-shot
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = "600 34px 'Inter', system-ui, sans-serif";
      ctx.fillText(label, 26, 22);
    } else {
      // Modifier / Function legend (Esc, F1..F12, Tab, Shift, Ctrl, Backspace, Enter...)
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const size = label.length >= 8 ? 19 : label.length >= 5 ? 21 : label.length >= 3 ? 24 : 28;
      ctx.font = `600 ${size}px 'Inter', system-ui, sans-serif`;
      ctx.fillText(label, 20, 44);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  legendCache.set(cacheKey, tex);
  return tex;
}

export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x09090b);

  // 1. Key Softbox (Warm Chalk Top-Right)
  const keyBox = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.MeshBasicMaterial({ color: 0xfff8ee, side: THREE.DoubleSide }),
  );
  keyBox.position.set(8, 7, 8);
  keyBox.lookAt(0, 0, 0);
  envScene.add(keyBox);

  // 2. Rim Strip Softbox (Crisp Studio Cool Left-Back)
  const rimStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 16),
    new THREE.MeshBasicMaterial({ color: 0xdce6f7, side: THREE.DoubleSide }),
  );
  rimStrip.position.set(-10, 4, -6);
  rimStrip.lookAt(0, 0, 0);
  envScene.add(rimStrip);

  // 3. Overhead Hairline Strip
  const topStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  topStrip.position.set(0, 12, 0);
  topStrip.lookAt(0, 0, 0);
  envScene.add(topStrip);

  // 4. Warm Architectural Bounce (Bottom-Right)
  const warmBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6),
    new THREE.MeshBasicMaterial({ color: 0x5c3424, side: THREE.DoubleSide }),
  );
  warmBounce.position.set(6, -8, 4);
  warmBounce.lookAt(0, 0, 0);
  envScene.add(warmBounce);

  const envRT = pmrem.fromScene(envScene, 0.035);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
  pmrem.dispose();

  return envRT.texture;
}

export function StudioEnvironmentRig({ exposure = 1.12 }: { exposure?: number }) {
  const { gl, scene } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = exposure;

    const prevEnv = scene.environment;
    const envTex = createStudioEnvironment(gl);
    scene.environment = envTex;

    return () => {
      if (scene.environment === envTex) {
        scene.environment = prevEnv;
      }
      envTex.dispose();
    };
  }, [exposure, gl, scene]);

  return null;
}

export function StudioThreePointLights({
  accentHex = "#D84A2E",
}: {
  accentHex?: string;
}) {
  return React.createElement(
    React.Fragment,
    null,
    React.createElement("ambientLight", { intensity: 0.48, color: "#FFFFFF" }),
    React.createElement("directionalLight", {
      position: [4.5, 6.2, 5.5],
      intensity: 2.35,
      color: "#FFF7ED",
    }),
    React.createElement("directionalLight", {
      position: [2.2, 0.8, 6.2],
      intensity: 1.2,
      color: "#FEF6EC",
    }),
    React.createElement("directionalLight", {
      position: [-5.5, 3.6, -4.6],
      intensity: 1.8,
      color: "#DBE8FF",
    }),
    React.createElement("pointLight", {
      position: [2.8, -2.1, 2.6],
      intensity: 2.4,
      distance: 14,
      color: accentHex,
    }),
  );
}
