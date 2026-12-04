"use client";

import React, {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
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
  productName: string;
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

export function HeroShowcase3D({
  modelType,
  activeVariant,
  fallbackImageUrl,
  productName,
}: HeroShowcase3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [hasWebGL, setHasWebGL] = useState(true);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl");
      if (!gl) {
        setHasWebGL(false);
      }
    } catch {
      setHasWebGL(false);
    }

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
  }, []);

  const fallbackView = (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-[#131317]">
      <img
        src={fallbackImageUrl}
        alt={productName}
        className="h-full w-full object-cover opacity-90"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0C]/80 via-transparent to-transparent" />
    </div>
  );

  const cameraPos: [number, number, number] =
    modelType === "MOUSE_PRO"
      ? [0.2, 1.32, 3.2]
      : modelType === "HEADPHONE_ARC"
        ? [0.25, 0.35, 4.35]
        : [0.25, 1.45, 4.15];

  return (
    <div
      ref={containerRef}
      className="relative h-[300px] w-full max-w-full overflow-hidden rounded-2xl border border-white/10 bg-[#111115] sm:h-[380px] lg:h-[440px] [&>div]:!w-full [&>div]:!max-w-full [&_canvas]:!w-full [&_canvas]:!max-w-full"
    >
      {/* Ambient Accent Halo */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35 transition-colors duration-500"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${activeVariant.accentHex}38 0%, transparent 66%)`,
        }}
      />

      {!hasWebGL ? (
        fallbackView
      ) : (
        <CanvasErrorBoundary fallback={fallbackView}>
          <Canvas
            frameloop={isVisible ? "always" : "never"}
            dpr={[1, 2]}
            camera={{ position: cameraPos, fov: 36 }}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          >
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
              enableZoom={false}
              enablePan={false}
              minPolarAngle={Math.PI / 5}
              maxPolarAngle={Math.PI / 1.7}
            />
          </Canvas>
        </CanvasErrorBoundary>
      )}

      {/* Minimal Hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px]">
        <span className="font-mono-tech rounded-full border border-white/15 bg-[#0A0A0C]/75 px-3 py-1 text-[#9E9A91] backdrop-blur-md">
          Vuốt để xoay 360°
        </span>
        <span className="font-mono-tech rounded-full border border-white/15 bg-[#0A0A0C]/75 px-3 py-1 text-[#F4F1EB] backdrop-blur-md">
          {activeVariant.name}
        </span>
      </div>
    </div>
  );
}
