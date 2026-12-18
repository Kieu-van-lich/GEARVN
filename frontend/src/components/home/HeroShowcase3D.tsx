"use client";

import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { Arc01ProceduralModel } from "@/components/three/Arc01ProceduralModel";
import { K65ProceduralModel } from "@/components/three/K65ProceduralModel";
import { K75ProceduralModel } from "@/components/three/K75ProceduralModel";
import { M1MouseProceduralModel } from "@/components/three/M1MouseProceduralModel";
import {
  StudioEnvironmentRig,
  StudioThreePointLights,
} from "@/components/three/studio-environment";

export interface ShowcaseVariantOption {
  code: string;
  name: string;
  primaryHex: string;
  accentHex: string;
}

export interface HeroShowcase3DProps {
  modelType: "KEYBOARD_75" | "KEYBOARD_65" | "HEADPHONE_ARC" | "MOUSE_PRO" | string;
  activeVariant: ShowcaseVariantOption;
  fallbackImageUrl: string;
  fallbackAltText?: string;
  isExactColorMatch?: boolean;
  productName: string;
  onWebglStateChange?: (is3DActive: boolean) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode; onError?: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function ResponsiveHeroCamera({
  modelType,
  controlsRef,
}: {
  modelType: string;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera, size } = useThree();

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    let pos: [number, number, number];
    let target: [number, number, number] = [0, 0, 0];
    let fov = 36;

    if (modelType === "HEADPHONE_ARC") {
      fov = 38;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const verticalZ = 4.55 / (2 * halfTan);
      const horizontalZ = 3.85 / (2 * halfTan * Math.max(0.75, aspect));
      const dist = Math.max(verticalZ, horizontalZ);
      pos = [0.45, 0.22, dist];
      target = [0, 0.04, 0];
    } else if (modelType === "MOUSE_PRO") {
      const scale = aspect < 1.25 ? Math.min(1.28, 1.25 / Math.max(0.75, aspect)) : 1;
      pos = [0.22 * scale, 1.32 * scale, 3.25 * scale];
      target = [0, 0.06, 0];
    } else {
      const scale = aspect < 1.5 ? Math.min(1.42, 1.5 / Math.max(0.85, aspect)) : 1;
      pos = [0.25 * scale, 1.48 * scale, 4.25 * scale];
      target = [0, 0, 0];
    }

    camera.position.set(...pos);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.target.set(...target);
      controlsRef.current.update();
    } else {
      camera.lookAt(...target);
    }
  }, [camera, controlsRef, modelType, size.height, size.width]);

  return null;
}

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    if (!gl) return false;
    // Release temporary probe context cleanly so browser contexts aren't exhausted
    const ext = (gl as WebGLRenderingContext).getExtension?.("WEBGL_lose_context");
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function HeroShowcase3D({
  modelType,
  activeVariant,
  fallbackImageUrl,
  fallbackAltText,
  isExactColorMatch = true,
  productName,
  onWebglStateChange,
}: HeroShowcase3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [hasWebGL, setHasWebGL] = useState<boolean>(() => detectWebGLSupport());
  const [canvasReady, setCanvasReady] = useState(false);

  const handleFallback = useCallback(() => {
    setHasWebGL(false);
    setCanvasReady(false);
    onWebglStateChange?.(false);
  }, [onWebglStateChange]);

  useEffect(() => {
    const supported = detectWebGLSupport();
    setHasWebGL(supported);
    onWebglStateChange?.(supported);

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [onWebglStateChange]);

  const fallbackView = (
    <div
      data-testid="hero-2d-fallback"
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-[#131317]"
    >
      <img
        src={fallbackImageUrl}
        alt={fallbackAltText || `${productName} — ${activeVariant.name}`}
        fetchPriority="high"
        className="h-full w-full object-cover opacity-95 transition-opacity duration-300"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0C]/80 via-transparent to-transparent" />
      {!isExactColorMatch && (
        <span
          data-testid="hero-2d-illustration-note"
          className="font-mono-tech absolute left-3 top-3 rounded-full border border-white/15 bg-[#0A0A0C]/80 px-3 py-1 text-[10px] text-[#F4F1EB] backdrop-blur-md"
        >
          Ảnh minh họa · Màu {activeVariant.name}
        </span>
      )}
    </div>
  );

  const cameraPos: [number, number, number] =
    modelType === "MOUSE_PRO"
      ? [0.22, 1.32, 3.25]
      : modelType === "HEADPHONE_ARC"
        ? [0.45, 0.22, 6.6]
        : [0.25, 1.48, 4.25];

  return (
    <div
      ref={containerRef}
      data-testid="hero-showcase-stage"
      className="relative h-[234px] w-full max-w-full overflow-hidden rounded-2xl border border-white/10 bg-[#111115] sm:h-[320px] lg:h-[376px] [&>div]:!w-full [&>div]:!max-w-full [&_canvas]:!w-full [&_canvas]:!max-w-full"
    >
      {/* Ambient Accent Halo (Original) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35 transition-colors duration-500"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${activeVariant.accentHex}38 0%, transparent 66%)`,
        }}
      />

      {!hasWebGL ? (
        fallbackView
      ) : (
        <CanvasErrorBoundary fallback={fallbackView} onError={handleFallback}>
          {!canvasReady && (
            <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center">
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#9E9A91]">
                Đang khởi tạo WebGL 3D…
              </span>
            </div>
          )}
          <Canvas
            frameloop={isVisible ? "always" : "never"}
            dpr={[1, 2]}
            camera={{
              position: cameraPos,
              fov: modelType === "HEADPHONE_ARC" ? 38 : 36,
            }}
            gl={{
              antialias: true,
              alpha: true,
              powerPreference: "high-performance",
            }}
            onCreated={({ gl }) => {
              setCanvasReady(true);
              onWebglStateChange?.(true);
              gl.domElement.addEventListener(
                "webglcontextlost",
                (e) => {
                  e.preventDefault();
                  handleFallback();
                },
                { once: true },
              );
            }}
          >
            <ResponsiveHeroCamera
              modelType={modelType}
              controlsRef={controlsRef}
            />
            <StudioEnvironmentRig exposure={1.15} />
            <StudioThreePointLights accentHex={activeVariant.accentHex} />

            <Suspense fallback={null}>
              {modelType === "KEYBOARD_75" && (
                <K75ProceduralModel
                  primaryHex={activeVariant.primaryHex}
                  accentHex={activeVariant.accentHex}
                  autoSpin
                />
              )}
              {modelType === "KEYBOARD_65" && (
                <K65ProceduralModel
                  primaryHex={activeVariant.primaryHex}
                  accentHex={activeVariant.accentHex}
                  autoSpin
                />
              )}
              {modelType === "MOUSE_PRO" && (
                <M1MouseProceduralModel
                  primaryHex={activeVariant.primaryHex}
                  accentHex={activeVariant.accentHex}
                  autoSpin
                />
              )}
              {modelType === "HEADPHONE_ARC" && (
                <Arc01ProceduralModel
                  primaryHex={activeVariant.primaryHex}
                  accentHex={activeVariant.accentHex}
                  autoSpin
                />
              )}
            </Suspense>

            <ContactShadows
              position={[
                0,
                modelType === "HEADPHONE_ARC"
                  ? -1.62
                  : modelType === "MOUSE_PRO"
                    ? -0.46
                    : -0.76,
                0,
              ]}
              opacity={0.5}
              scale={modelType === "MOUSE_PRO" ? 5 : 7}
              blur={2.4}
              far={3.0}
              resolution={256}
              color="#020203"
            />

            <OrbitControls
              ref={controlsRef}
              enableZoom={false}
              enablePan={false}
              minPolarAngle={Math.PI / 5}
              maxPolarAngle={Math.PI / 1.7}
            />
          </Canvas>
        </CanvasErrorBoundary>
      )}

      {/* Bottom Hint & Active Variant Badge */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex items-center justify-between gap-2 px-3 text-[11px]">
        {hasWebGL ? (
          <span
            data-testid="hero-3d-hint"
            className="font-mono-tech shrink-0 rounded-full border border-white/15 bg-[#0A0A0C]/75 px-3 py-1 text-[#9E9A91] backdrop-blur-md"
          >
            Vuốt để xoay 360°
          </span>
        ) : (
          <span
            data-testid="hero-2d-hint"
            className="font-mono-tech shrink-0 rounded-full border border-white/15 bg-[#0A0A0C]/75 px-3 py-1 text-[#9E9A91] backdrop-blur-md"
          >
            Chế độ ảnh 2D
          </span>
        )}
        <span
          data-testid="hero-variant-badge"
          className="font-mono-tech max-w-[48%] truncate rounded-full border border-white/15 bg-[#0A0A0C]/75 px-3 py-1 text-[#F4F1EB] backdrop-blur-md"
        >
          {activeVariant.name}
        </span>
      </div>
    </div>
  );
}
