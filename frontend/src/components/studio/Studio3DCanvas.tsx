"use client";

import React, {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import type { CustomComponentOptionDto } from "@/lib/types";
import { Arc01ProceduralModel } from "@/components/three/Arc01ProceduralModel";
import { K65ProceduralModel } from "@/components/three/K65ProceduralModel";
import { K75ProceduralModel } from "@/components/three/K75ProceduralModel";
import { M1MouseProceduralModel } from "@/components/three/M1MouseProceduralModel";
import {
  StudioEnvironmentRig,
  StudioThreePointLights,
} from "@/components/three/studio-environment";

export type CameraPreset = "hero" | "top" | "side" | "exploded";

export interface Studio3DCanvasProps {
  modelType: "KEYBOARD_75" | "KEYBOARD_65" | "HEADPHONE_ARC" | "MOUSE_PRO" | string;
  productName: string;
  fallbackImageUrl: string;
  selectedOptionsByGroup: Record<string, CustomComponentOptionDto | undefined>;
  explodeFactor: number;
  cameraPreset: CameraPreset;
  presetVersion: number;
  autoRotate: boolean;
  soundTestEnabled: boolean;
  engravingText?: string;
  onModelClick?: () => void;
  onPresetChange?: (preset: CameraPreset) => void;
  onExplodeChange?: (value: number) => void;
  onToggleAutoRotate?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function getCameraCoords(
  preset: CameraPreset,
  modelType: string,
): { position: [number, number, number]; target: [number, number, number] } {
  const isMouse = modelType === "MOUSE_PRO";
  const isHeadphone = modelType === "HEADPHONE_ARC";

  switch (preset) {
    case "top":
      return {
        position: [0, isMouse ? 3.5 : 4.7, 0.35],
        target: [0, 0, 0],
      };
    case "side":
      return {
        position: isHeadphone ? [4.2, 0.3, 0.8] : isMouse ? [3.3, 0.6, 0.8] : [3.95, 0.85, 1.4],
        target: [0, 0, 0],
      };
    case "exploded":
      return {
        position: isMouse ? [2.15, 1.45, 3.1] : isHeadphone ? [1.2, 0.65, 4.55] : [2.85, 2.05, 4.4],
        target: [0, 0.08, 0],
      };
    case "hero":
    default:
      if (isMouse) {
        return { position: [-0.18, 1.25, 3.05], target: [0, 0.12, 0] };
      }
      if (isHeadphone) {
        return { position: [0.95, 0.42, 5.85], target: [0, 0.02, 0] };
      }
      if (modelType === "KEYBOARD_65") {
        return { position: [0.28, 1.72, 3.85], target: [0, 0, 0] };
      }
      return { position: [0.32, 1.85, 4.15], target: [0, 0, 0] };
  }
}

function CameraRig({
  preset,
  presetVersion,
  modelType,
  autoRotate,
  controlsRef,
}: {
  preset: CameraPreset;
  presetVersion: number;
  modelType: string;
  autoRotate: boolean;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const isTransitioning = useRef(false);
  const goalPos = useRef(new THREE.Vector3(0.35, 1.75, 4.15));
  const goalTarget = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    const { position, target } = getCameraCoords(preset, modelType);
    goalPos.current.set(...position);
    goalTarget.current.set(...target);
    isTransitioning.current = true;
  }, [preset, presetVersion, modelType]);

  useFrame((_, delta) => {
    if (!isTransitioning.current) return;
    const t = Math.min(1, delta * 6.5);
    camera.position.lerp(goalPos.current, t);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(goalTarget.current, t);
      controlsRef.current.update();
    } else {
      camera.lookAt(goalTarget.current);
    }

    if (camera.position.distanceTo(goalPos.current) < 0.02) {
      camera.position.copy(goalPos.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(goalTarget.current);
        controlsRef.current.update();
      }
      isTransitioning.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableZoom
      enablePan={false}
      minDistance={2.2}
      maxDistance={7.5}
      minPolarAngle={Math.PI / 10}
      maxPolarAngle={Math.PI / 1.65}
      autoRotate={autoRotate && !isTransitioning.current}
      autoRotateSpeed={1.25}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}

export function Studio3DCanvas({
  modelType,
  productName,
  fallbackImageUrl,
  selectedOptionsByGroup,
  explodeFactor,
  cameraPreset,
  presetVersion,
  autoRotate,
  soundTestEnabled,
  engravingText,
  onModelClick,
  onPresetChange,
  onExplodeChange,
  onToggleAutoRotate,
}: Studio3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [hasWebGL, setHasWebGL] = useState(true);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl");
      if (!gl) setHasWebGL(false);
    } catch {
      setHasWebGL(false);
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setIsVisible(entries[0].isIntersecting);
      },
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const activeAccentHex =
    selectedOptionsByGroup.keycapAccent?.swatchHex ||
    selectedOptionsByGroup.waveguideRing?.swatchHex ||
    selectedOptionsByGroup.scrollWheel?.swatchHex ||
    "#D84A2E";

  const fallbackView = (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-[#131317]">
      <img
        src={fallbackImageUrl}
        alt={productName}
        className="h-full w-full object-cover opacity-85"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0C]/85 via-transparent to-transparent" />
      <span className="font-mono-tech absolute bottom-4 left-4 rounded-full border border-white/15 bg-[#0A0A0C]/80 px-3 py-1 text-[11px] text-[#9E9A91]">
        Xem trước 2D (WebGL tạm không khả dụng)
      </span>
    </div>
  );

  const presets: { key: CameraPreset; label: string }[] = [
    { key: "hero", label: "Góc 3/4" },
    { key: "top", label: "Từ trên" },
    { key: "side", label: "Mặt hông" },
    { key: "exploded", label: "Exploded" },
  ];

  return (
    <div
      ref={containerRef}
      className="relative flex h-[360px] w-full max-w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111115] sm:h-[460px] lg:h-[580px]"
    >
      {/* Ambient Radial Accent */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30 transition-colors duration-500"
        style={{
          background: `radial-gradient(circle at 50% 46%, ${activeAccentHex}42 0%, transparent 65%)`,
        }}
      />

      {/* Top HUD: Presets & Auto-Rotate */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0A0A0C]/70 px-3 py-2.5 backdrop-blur-md sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((p) => {
            const active = cameraPreset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                data-testid={`camera-preset-${p.key}`}
                onClick={() => onPresetChange?.(p.key)}
                className={`font-mono-tech rounded-full px-2.5 py-1 text-[11px] transition ${
                  active
                    ? "bg-[#D84A2E] text-[#F4F1EB]"
                    : "border border-white/10 bg-white/[0.04] text-[#9E9A91] hover:border-white/25 hover:text-[#F4F1EB]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onToggleAutoRotate?.()}
          className={`font-mono-tech rounded-full border px-2.5 py-1 text-[11px] transition ${
            autoRotate
              ? "border-[#D84A2E]/60 bg-[#D84A2E]/15 text-[#F4F1EB]"
              : "border-white/10 bg-white/[0.03] text-[#9E9A91] hover:text-[#F4F1EB]"
          }`}
        >
          {autoRotate ? "Tự xoay: BẬT" : "Tự xoay: TẮT"}
        </button>
      </div>

      {/* Interactive 3D Viewport */}
      <div className="relative flex-1 w-full max-w-full [&>div]:!w-full [&>div]:!max-w-full [&_canvas]:!w-full [&_canvas]:!max-w-full">
        {!hasWebGL ? (
          fallbackView
        ) : (
          <CanvasErrorBoundary fallback={fallbackView}>
            <Canvas
              frameloop={isVisible ? "always" : "never"}
              dpr={[1, 2]}
              camera={{ position: [0.35, 1.78, 4.2], fov: 36 }}
              gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            >
              <StudioEnvironmentRig exposure={1.15} />
              <StudioThreePointLights accentHex={activeAccentHex} />

              <Suspense fallback={null}>
                {modelType === "KEYBOARD_75" && (
                  <K75ProceduralModel
                    selected={selectedOptionsByGroup}
                    explodeFactor={explodeFactor}
                    onClickMesh={soundTestEnabled ? onModelClick : undefined}
                  />
                )}
                {modelType === "KEYBOARD_65" && (
                  <K65ProceduralModel
                    selected={selectedOptionsByGroup}
                    explodeFactor={explodeFactor}
                    onClickMesh={soundTestEnabled ? onModelClick : undefined}
                  />
                )}
                {modelType === "MOUSE_PRO" && (
                  <M1MouseProceduralModel
                    selected={selectedOptionsByGroup}
                    explodeFactor={explodeFactor}
                    onClickMesh={onModelClick}
                  />
                )}
                {modelType === "HEADPHONE_ARC" && (
                  <Arc01ProceduralModel
                    selected={selectedOptionsByGroup}
                    explodeFactor={explodeFactor}
                    onClickMesh={onModelClick}
                  />
                )}
              </Suspense>

              <ContactShadows
                position={[
                  0,
                  modelType === "HEADPHONE_ARC"
                    ? -1.66
                    : modelType === "MOUSE_PRO"
                      ? -0.58
                      : -0.82,
                  0,
                ]}
                opacity={0.48}
                scale={modelType === "MOUSE_PRO" ? 5 : 7}
                blur={2.4}
                far={3.2}
                resolution={256}
                color="#020203"
              />

              <CameraRig
                preset={cameraPreset}
                presetVersion={presetVersion}
                modelType={modelType}
                autoRotate={autoRotate}
                controlsRef={controlsRef}
              />
            </Canvas>
          </CanvasErrorBoundary>
        )}

        {/* Laser Engraving Preview Overlay */}
        {engravingText && engravingText.trim().length > 0 && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-xl border border-[#C89B6E]/45 bg-[#0A0A0C]/85 px-3 py-1.5 backdrop-blur-md">
            <p className="font-mono-tech text-[9px] uppercase tracking-widest text-[#C89B6E]">
              Khắc Laser Độc Bản
            </p>
            <p className="font-mono-tech text-xs font-semibold tracking-wider text-[#F4F1EB]">
              {engravingText.trim()}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Exploded CAD Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0A0A0C]/80 px-3 py-2.5 backdrop-blur-md sm:px-4">
        <div className="flex min-w-[200px] flex-1 items-center gap-3">
          <label
            htmlFor="explode-cad-slider"
            className="font-mono-tech whitespace-nowrap text-[11px] uppercase tracking-wider text-[#9E9A91]"
          >
            Exploded CAD
          </label>
          <input
            id="explode-cad-slider"
            data-testid="explode-cad-slider"
            type="range"
            min={0}
            max={100}
            value={Math.round(explodeFactor * 100)}
            onChange={(e) => onExplodeChange?.(Number(e.target.value) / 100)}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#D84A2E]"
          />
          <span className="font-mono-tech w-10 text-right text-xs text-[#F4F1EB]">
            {Math.round(explodeFactor * 100)}%
          </span>
        </div>

        <span
          data-testid="studio-gesture-hint-mobile"
          className="font-mono-tech w-full text-[10px] leading-snug text-[#9E9A91] sm:hidden"
        >
          Kéo để xoay · Chụm 2 ngón để zoom · Chạm mô hình để thử âm
        </span>
        <span
          data-testid="studio-gesture-hint-desktop"
          className="font-mono-tech hidden text-[11px] text-[#9E9A91] sm:inline"
        >
          Kéo để xoay · Cuộn để zoom · Click mô hình để thử âm
        </span>
      </div>
    </div>
  );
}
