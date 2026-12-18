"use client";

import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { Box, Images, RefreshCw } from "lucide-react";
import type { CustomComponentOptionDto } from "@/lib/types";
import type { ResolvedVariantMedia, Studio2DGalleryItem } from "@/lib/variant-media";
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
  previewMedia: ResolvedVariantMedia;
  gallery2D: Studio2DGalleryItem[];
  selectedOptionsByGroup: Record<string, CustomComponentOptionDto | undefined>;
  explodeFactor: number;
  cameraPreset: CameraPreset;
  presetVersion: number;
  autoRotate: boolean;
  soundTestEnabled: boolean;
  engravingText?: string;
  compactMobile?: boolean;
  onModelClick?: () => void;
  onPresetChange?: (preset: CameraPreset) => void;
  onExplodeChange?: (value: number) => void;
  onToggleAutoRotate?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { onError: () => void; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  // Allow explicit test simulation via ?force2d=1 or window.__GEARVN_DISABLE_WEBGL__
  if (
    (window as unknown as { __GEARVN_DISABLE_WEBGL__?: boolean })
      .__GEARVN_DISABLE_WEBGL__
  ) {
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("force2d") === "1" || params.get("webgl") === "0") {
      return false;
    }
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    if (!gl) return false;
    const lose = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return true;
  } catch {
    return false;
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
        position: isHeadphone
          ? [4.2, 0.3, 0.8]
          : isMouse
            ? [3.3, 0.6, 0.8]
            : [3.95, 0.85, 1.4],
        target: [0, 0, 0],
      };
    case "exploded":
      return {
        position: isMouse
          ? [2.15, 1.45, 3.1]
          : isHeadphone
            ? [1.2, 0.65, 4.55]
            : [2.85, 2.05, 4.4],
        target: [0, 0.08, 0],
      };
    case "hero":
    default:
      if (isMouse) return { position: [-0.18, 1.25, 3.05], target: [0, 0.12, 0] };
      if (isHeadphone) return { position: [0.95, 0.42, 5.85], target: [0, 0.02, 0] };
      if (modelType === "KEYBOARD_65") return { position: [0.28, 1.72, 3.85], target: [0, 0, 0] };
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
  previewMedia,
  gallery2D,
  selectedOptionsByGroup,
  explodeFactor,
  cameraPreset,
  presetVersion,
  autoRotate,
  soundTestEnabled,
  engravingText,
  compactMobile = false,
  onModelClick,
  onPresetChange,
  onExplodeChange,
  onToggleAutoRotate,
}: Studio3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [isVisible, setIsVisible] = useState(true);

  // 2D-first state: renders crisp 2D image immediately, then activates 3D only when WebGL is supported
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [webglStatus, setWebglStatus] = useState<"checking" | "ready" | "unavailable" | "error">(
    "checking",
  );
  const [canvasReady, setCanvasReady] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [selected2DUrl, setSelected2DUrl] = useState<string>(previewMedia.imageUrl);

  // Sync primary 2D image whenever selected finish color changes (never lets stale color override new selection)
  useEffect(() => {
    setSelected2DUrl(previewMedia.imageUrl);
  }, [previewMedia.imageUrl]);

  const initWebGL = useCallback(() => {
    setWebglStatus("checking");
    setCanvasReady(false);
    const supported = detectWebGLSupport();
    if (!supported) {
      setWebglStatus("unavailable");
      setViewMode("2d");
      return;
    }
    setWebglStatus("ready");
    setViewMode("3d");
  }, []);

  useEffect(() => {
    // Paint 2D first, then check & mount WebGL cleanly on next idle frame
    const timer = setTimeout(() => {
      initWebGL();
    }, 120);
    return () => clearTimeout(timer);
  }, [initWebGL, retryCount]);

  // Watchdog: if 3D Canvas fails to become ready within 6s, fall back cleanly to 2D
  useEffect(() => {
    if (viewMode !== "3d" || canvasReady) return;
    const watchdog = setTimeout(() => {
      setWebglStatus("error");
      setViewMode("2d");
    }, 6000);
    return () => clearTimeout(watchdog);
  }, [viewMode, canvasReady]);

  useEffect(() => {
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

  const active2DItem = useMemo(
    () => gallery2D.find((item) => item.url === selected2DUrl) ?? gallery2D[0],
    [gallery2D, selected2DUrl],
  );

  const activeAccentHex =
    selectedOptionsByGroup.keycapAccent?.swatchHex ||
    selectedOptionsByGroup.waveguideRing?.swatchHex ||
    selectedOptionsByGroup.scrollWheel?.swatchHex ||
    "#E3482B";

  const is3DActive = viewMode === "3d" && webglStatus === "ready";
  const presets: { key: CameraPreset; label: string }[] = [
    { key: "hero", label: "Góc 3/4" },
    { key: "top", label: "Từ trên" },
    { key: "side", label: "Mặt hông" },
    { key: "exploded", label: "Xem cấu tạo" },
  ];

  const heightClass = compactMobile
    ? "h-[240px] sm:h-[360px] lg:h-[520px]"
    : "h-[330px] sm:h-[430px] lg:h-[520px]";

  return (
    <div
      ref={containerRef}
      data-testid="studio-stage-container"
      data-render-mode={is3DActive ? "3d" : "2d"}
      className="overflow-hidden rounded-2xl border border-white/12 bg-[#141417]"
    >
      {/* Top Bar: ONLY show 3D presets when 3D is active; otherwise clean 2D gallery bar + Retry 3D */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#19191C] px-3.5 py-2.5 sm:px-4">
        {is3DActive ? (
          <div
            data-testid="studio-3d-controls"
            className="flex flex-wrap items-center gap-1.5"
          >
            {presets.map((p) => {
              const active = cameraPreset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  data-testid={`camera-preset-${p.key}`}
                  onClick={() => onPresetChange?.(p.key)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#C7381E] text-white"
                      : "border border-white/12 bg-[#0D0D0F] text-[#B1B1B8] hover:border-white/30 hover:text-[#F5F5F7]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div
            data-testid="studio-2d-header"
            className="flex items-center gap-2 text-xs text-[#B1B1B8]"
          >
            <Images className="h-4 w-4 text-[#F05A3E]" />
            <span>
              {webglStatus === "unavailable"
                ? "Chế độ ảnh 2D (trình duyệt chưa bật WebGL)"
                : webglStatus === "error"
                  ? "Chế độ ảnh 2D (tải 3D quá chậm hoặc mất ngữ cảnh đồ họa)"
                  : "Chế độ ảnh 2D thực tế"}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {is3DActive && (
            <button
              type="button"
              onClick={() => onToggleAutoRotate?.()}
              className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                autoRotate
                  ? "border-[#E3482B] bg-[#E3482B]/15 text-[#F5F5F7]"
                  : "border-white/12 bg-[#0D0D0F] text-[#B1B1B8] hover:text-[#F5F5F7]"
              }`}
            >
              {autoRotate ? "Tự xoay: Bật" : "Tự xoay: Tắt"}
            </button>
          )}

          {webglStatus === "ready" ? (
            <button
              type="button"
              data-testid="studio-mode-toggle"
              onClick={() => setViewMode((m) => (m === "3d" ? "2d" : "3d"))}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D0D0F] px-3 py-1 text-xs font-semibold text-[#F5F5F7] hover:border-[#E3482B]"
            >
              {is3DActive ? (
                <>
                  <Images className="h-3.5 w-3.5 text-[#F05A3E]" />
                  <span>Xem ảnh 2D</span>
                </>
              ) : (
                <>
                  <Box className="h-3.5 w-3.5 text-[#F05A3E]" />
                  <span>Mở 3D</span>
                </>
              )}
            </button>
          ) : webglStatus === "unavailable" || webglStatus === "error" ? (
            <button
              type="button"
              data-testid="studio-retry-3d"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#0D0D0F] px-3 py-1 text-xs font-semibold text-[#F5F5F7] hover:border-[#E3482B]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#F05A3E]" />
              <span>Thử lại 3D</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Stage Area */}
      <div className={`relative w-full overflow-hidden bg-[#111114] ${heightClass}`}>
        {/* Always keep 2D image underneath so initial load & mode transitions never flash empty */}
        <div
          className={`absolute inset-0 transition-opacity duration-300 ${
            is3DActive && canvasReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <img
            src={active2DItem?.url || previewMedia.imageUrl}
            alt={active2DItem?.alt || `${productName} — ${previewMedia.colorName}`}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-[#0D0D0F]/90 via-[#0D0D0F]/35 to-transparent px-4 pb-3 pt-10">
            <span
              data-testid="studio-2d-color-caption"
              className="text-xs font-medium text-[#F5F5F7]"
            >
              {!previewMedia.isExactColorMatch &&
              active2DItem?.url === previewMedia.imageUrl
                ? `Ảnh minh họa · Màu đang chọn: ${previewMedia.colorName}`
                : active2DItem?.label || previewMedia.colorName || productName}
            </span>
          </div>
        </div>

        {/* 3D WebGL Canvas (only mounted when WebGL is supported and mode === 3d) */}
        {is3DActive && (
          <div
            style={{ touchAction: "pan-y" }}
            className="relative z-10 h-full w-full max-w-full [&>div]:!w-full [&>div]:!max-w-full [&_canvas]:!w-full [&_canvas]:!max-w-full"
          >
            <CanvasErrorBoundary
              onError={() => {
                setWebglStatus("error");
                setViewMode("2d");
              }}
            >
              <Canvas
                key={`${modelType}-${retryCount}`}
                frameloop={isVisible ? "always" : "never"}
                dpr={[1, 2]}
                camera={{ position: [0.35, 1.78, 4.2], fov: 36 }}
                gl={{
                  antialias: true,
                  alpha: true,
                  powerPreference: "high-performance",
                }}
                onCreated={({ gl }) => {
                  setCanvasReady(true);
                  const dom = gl.domElement;
                  const onLost = (ev: Event) => {
                    ev.preventDefault();
                    setWebglStatus("error");
                    setViewMode("2d");
                  };
                  dom.addEventListener("webglcontextlost", onLost, false);
                }}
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
          </div>
        )}

        {/* Engraving Preview Badge */}
        {engravingText && engravingText.trim().length > 0 && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-white/20 bg-[#0D0D0F]/88 px-3 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F05A3E]">
              Khắc laser
            </p>
            <p className="font-mono-tech text-xs font-semibold text-[#F5F5F7]">
              {engravingText.trim()}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Bar: 3D Explode Slider ONLY in 3D mode; 2D Thumbnail Strip in 2D mode */}
      {is3DActive ? (
        <div
          data-testid="studio-3d-footer"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#19191C] px-4 py-2.5"
        >
          <div className="flex min-w-[200px] flex-1 items-center gap-3">
            <label
              htmlFor="explode-cad-slider"
              className="whitespace-nowrap text-xs font-semibold text-[#B1B1B8]"
            >
              Tách lớp cấu tạo
            </label>
            <input
              id="explode-cad-slider"
              data-testid="explode-cad-slider"
              type="range"
              min={0}
              max={100}
              value={Math.round(explodeFactor * 100)}
              onChange={(e) => onExplodeChange?.(Number(e.target.value) / 100)}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#E3482B]"
            />
            <span className="font-mono-tech w-10 text-right text-xs text-[#F5F5F7]">
              {Math.round(explodeFactor * 100)}%
            </span>
          </div>

          <span className="hidden text-xs text-[#B1B1B8] sm:inline">
            Kéo để xoay · Cuộn để thu phóng
          </span>
        </div>
      ) : (
        <div
          data-testid="studio-2d-gallery-strip"
          className="flex items-center gap-2 overflow-x-auto border-t border-white/10 bg-[#19191C] px-3.5 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {gallery2D.map((item) => {
            const active = item.url === (active2DItem?.url ?? "");
            return (
              <button
                key={`${item.url}-${item.label}`}
                type="button"
                onClick={() => setSelected2DUrl(item.url)}
                aria-current={active ? "true" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-xl border p-1.5 pr-3 text-left transition-colors ${
                  active
                    ? "border-[#E3482B] bg-[#0D0D0F] text-[#F5F5F7]"
                    : "border-white/10 bg-[#0D0D0F]/50 text-[#B1B1B8] hover:border-white/25"
                }`}
              >
                <img
                  src={item.url}
                  alt={item.alt}
                  className="h-10 w-12 rounded-lg object-cover"
                />
                <span className="max-w-[110px] truncate text-xs font-medium">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
