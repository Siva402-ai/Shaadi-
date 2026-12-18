import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Html, Lightformer, OrbitControls, useProgress } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Compass, Layers, RotateCcw, AlertTriangle } from "lucide-react";
import { Hall3DArchitecture } from "./Hall3DArchitecture";
import { SeatingPlan, SeatingProblem, TableDerived } from "../generated/types";
import {
  classifyTable,
  computeLegendCounts,
  formatShortTableId,
  formatTableLabel,
  TableCategory,
} from "../lib/hallData";
import { cn } from "../lib/utils";
import { Hall3DPreviewSidebar } from "./Hall3DPreviewSidebar";
import { Button } from "./ui/button";

interface Hall3DPreviewPageProps {
  problem: SeatingProblem;
  derivedTables: TableDerived[];
  activePlan: SeatingPlan | null;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  onGo2D: () => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 16.5, 25.5);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.3, -0.6);
const TOP_CAM_POS = new THREE.Vector3(0, 32.0, 3.8);
const TOP_TARGET = new THREE.Vector3(0, 0, 0.2);

const RING_COLORS: Record<TableCategory, string> = {
  warm: "#F59E0B",
  draughty: "#60A5FA",
  accessible: "#4ADE80",
  normal: "#E8DFCE",
};

const CLOTH_COLORS: Record<TableCategory, string> = {
  warm: "#E3B878",
  draughty: "#BDD6EA",
  accessible: "#A8C9A3",
  normal: "#EFE7D6",
};

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function isWebGLSupported(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

function tableToWorld(table: TableDerived, tables: TableDerived[]): [number, number] {
  const minX = Math.min(...tables.map((t) => t.x), 3.8);
  const maxX = Math.max(...tables.map((t) => t.x), 26.2);
  const minY = Math.min(...tables.map((t) => t.y), 5.0);
  const maxY = Math.max(...tables.map((t) => t.y), 21.8);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  // Center 7x8 grid cleanly between dance floor (z=-7.1) and south doors (z=+12)
  const wx = (table.x - midX) * 0.88;
  const wz = (table.y - midY) * 0.78 + 1.4;
  return [wx, wz];
}

const LoadingOverlay: React.FC = () => {
  const { progress } = useProgress();
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-navy-950/85 text-ivory-100 text-sm gap-2">
      <div className="font-serif text-lg">Preparing 3D Hall Preview...</div>
      <div className="w-48 h-1.5 rounded-full bg-navy-800 overflow-hidden">
        <div
          className="h-full bg-amberbrand-500 transition-all"
          style={{ width: `${Math.round(progress)}%` }}
        />
      </div>
    </div>
  );
};

interface CameraRigProps {
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  desiredPos: THREE.Vector3 | null;
  desiredTarget: THREE.Vector3 | null;
  onReached: () => void;
  reducedMotion: boolean;
}

const CameraRig: React.FC<CameraRigProps> = ({
  controlsRef,
  desiredPos,
  desiredTarget,
  onReached,
  reducedMotion,
}) => {
  const { camera } = useThree();
  useFrame((_, delta) => {
    if (!desiredPos || !desiredTarget || !controlsRef.current) return;
    if (reducedMotion) {
      camera.position.copy(desiredPos);
      controlsRef.current.target.copy(desiredTarget);
      controlsRef.current.update();
      onReached();
      return;
    }
    const alpha = Math.min(1, delta * 5.0);
    camera.position.lerp(desiredPos, alpha);
    controlsRef.current.target.lerp(desiredTarget, alpha);
    controlsRef.current.update();
    if (camera.position.distanceTo(desiredPos) < 0.08) {
      onReached();
    }
  });
  return null;
};

function makeWheelchairDecalTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(90, 168, 110, 0.35)";
    ctx.fillRect(6, 6, 52, 52);
    ctx.strokeStyle = "#4ADE80";
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 48, 48);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♿", 32, 34);
  }
  return new THREE.CanvasTexture(c);
}

const SnapshotCapturer: React.FC<{
  selectedTable: TableDerived | null;
  tables: TableDerived[];
  onSnapshot: (url: string | null) => void;
}> = ({ selectedTable, tables, onSnapshot }) => {
  const { gl, scene } = useThree();
  const snapCam = useMemo(() => new THREE.PerspectiveCamera(38, 16 / 10, 0.1, 60), []);
  const rt = useMemo(() => new THREE.WebGLRenderTarget(256, 160), []);

  useEffect(() => {
    if (!selectedTable) return;
    const timer = window.setTimeout(() => {
      try {
        const [wx, wz] = tableToWorld(selectedTable, tables);
        snapCam.position.set(wx, 2.5, wz + 3.4);
        snapCam.lookAt(wx, 0.55, wz);
        const prevTarget = gl.getRenderTarget();
        gl.setRenderTarget(rt);
        gl.render(scene, snapCam);
        const buf = new Uint8Array(256 * 160 * 4);
        gl.readRenderTargetPixels(rt, 0, 0, 256, 160, buf);
        gl.setRenderTarget(prevTarget);

        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 160;
        const ctx = c.getContext("2d");
        if (ctx) {
          const imgData = ctx.createImageData(256, 160);
          // Flip Y from WebGL bottom-up pixels
          for (let y = 0; y < 160; y += 1) {
            const srcRow = (159 - y) * 256 * 4;
            const dstRow = y * 256 * 4;
            imgData.data.set(buf.subarray(srcRow, srcRow + 256 * 4), dstRow);
          }
          ctx.putImageData(imgData, 0, 0);
          onSnapshot(c.toDataURL("image/png"));
        }
      } catch {
        onSnapshot(null);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [selectedTable, tables, gl, scene, snapCam, rt, onSnapshot]);

  useEffect(() => () => rt.dispose(), [rt]);
  return null;
};

interface SceneContentProps {
  tables: TableDerived[];
  activePlan: SeatingPlan | null;
  selectedTableId: string | null;
  hoveredTableId: string | null;
  categoryFilter: TableCategory | "all";
  onSelectTable: (id: string) => void;
  onHoverTable: (id: string | null) => void;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  desiredPos: THREE.Vector3 | null;
  desiredTarget: THREE.Vector3 | null;
  onCameraReached: () => void;
  onUserDrag: () => void;
  reducedMotion: boolean;
  onSnapshot: (url: string | null) => void;
  selectedTable: TableDerived | null;
}

const Hall3DSceneContent: React.FC<SceneContentProps> = ({
  tables,
  activePlan,
  selectedTableId,
  hoveredTableId,
  categoryFilter,
  onSelectTable,
  onHoverTable,
  controlsRef,
  desiredPos,
  desiredTarget,
  onCameraReached,
  onUserDrag,
  reducedMotion,
  onSnapshot,
  selectedTable,
}) => {
  const seatedByTable = useMemo(() => {
    const m = new Map<string, number>();
    if (activePlan) {
      for (const a of Object.values(activePlan.assignments)) {
        m.set(a.tableId, (m.get(a.tableId) || 0) + 1);
      }
    }
    return m;
  }, [activePlan]);

  // Lathe geometry for draped tablecloth (bottom -> top -> center for outward normals)
  const clothGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.88, 0.04),
      new THREE.Vector2(0.84, 0.35),
      new THREE.Vector2(0.81, 0.68),
      new THREE.Vector2(0.76, 0.78),
      new THREE.Vector2(0.0, 0.78),
    ];
    return new THREE.LatheGeometry(pts, 28);
  }, []);

  const wcDecalTex = useMemo(() => makeWheelchairDecalTexture(), []);

  // Instanced chairs (seat + backrest) + dinner plates around all 56 tables
  const chairSeatRef = useRef<THREE.InstancedMesh>(null);
  const chairBackRef = useRef<THREE.InstancedMesh>(null);
  const plateMeshRef = useRef<THREE.InstancedMesh>(null);

  const { seatMats, backMats, plateMats } = useMemo(() => {
    const seats: THREE.Matrix4[] = [];
    const backs: THREE.Matrix4[] = [];
    const plates: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    for (const t of tables) {
      const [wx, wz] = tableToWorld(t, tables);
      const count = t.accessible ? 6 : 8;
      for (let i = 0; i < count; i += 1) {
        const ang = t.accessible
          ? Math.PI * 0.22 + (i / Math.max(1, count - 1)) * Math.PI * 1.56
          : (i / count) * Math.PI * 2;
        const cx = wx + Math.cos(ang) * 1.06;
        const cz = wz - Math.sin(ang) * 1.06;
        dummy.position.set(cx, 0.34, cz);
        dummy.rotation.set(0, ang, 0);
        dummy.updateMatrix();
        seats.push(dummy.matrix.clone());

        dummy.position.set(wx + Math.cos(ang) * 1.2, 0.6, wz - Math.sin(ang) * 1.2);
        dummy.rotation.set(0, ang, 0);
        dummy.updateMatrix();
        backs.push(dummy.matrix.clone());

        dummy.position.set(wx + Math.cos(ang) * 0.54, 0.8, wz - Math.sin(ang) * 0.54);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        plates.push(dummy.matrix.clone());
      }
    }
    return { seatMats: seats, backMats: backs, plateMats: plates };
  }, [tables]);

  useEffect(() => {
    if (chairSeatRef.current) {
      seatMats.forEach((m, idx) => chairSeatRef.current!.setMatrixAt(idx, m));
      chairSeatRef.current.instanceMatrix.needsUpdate = true;
    }
    if (chairBackRef.current) {
      backMats.forEach((m, idx) => chairBackRef.current!.setMatrixAt(idx, m));
      chairBackRef.current.instanceMatrix.needsUpdate = true;
    }
    if (plateMeshRef.current) {
      plateMats.forEach((m, idx) => plateMeshRef.current!.setMatrixAt(idx, m));
      plateMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [seatMats, backMats, plateMats]);

  return (
    <>
      <color attach="background" args={["#141A2E"]} />
      <ambientLight intensity={0.55} color="#FFF3DC" />
      <directionalLight position={[6, 18, 12]} intensity={0.95} castShadow color="#FFEBD0" />
      <directionalLight position={[-12, 8, -4]} intensity={0.3} color="#B8D4F5" />

      <Environment resolution={128}>
        <Lightformer intensity={1.4} position={[0, 10, 0]} scale={[16, 10, 1]} rotation={[Math.PI / 2, 0, 0]} color="#FFF0D4" />
        <Lightformer intensity={0.8} position={[-14, 4, 0]} scale={[12, 4, 1]} rotation={[0, Math.PI / 2, 0]} color="#D6B5F0" />
        <Lightformer intensity={0.8} position={[14, 4, 0]} scale={[12, 4, 1]} rotation={[0, -Math.PI / 2, 0]} color="#FFB870" />
      </Environment>

      <Hall3DArchitecture reducedMotion={reducedMotion} />

      {/* 56 Tables + Lathe Cloths + Centerpieces + Glowing Floor Rings + Billboard Number Badges */}
      {tables.map((t) => {
        const [wx, wz] = tableToWorld(t, tables);
        const cat = classifyTable(t);
        const isSelected = selectedTableId === t.id;
        const isHovered = hoveredTableId === t.id;
        const dimmed = categoryFilter !== "all" && categoryFilter !== cat;
        const ringColor = t.closed ? "#EF4444" : RING_COLORS[cat];
        const clothColor = t.closed ? "#7F1D1D" : CLOTH_COLORS[cat];
        const seatedCount = seatedByTable.get(t.id) || 0;

        return (
          <group
            key={t.id}
            position={[wx, isSelected ? 0.1 : 0, wz]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectTable(t.id);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHoverTable(t.id);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              onHoverTable(null);
              document.body.style.cursor = "auto";
            }}
          >
            {/* Glowing Floor Ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
              <ringGeometry args={[0.94, isSelected ? 1.22 : 1.07, 36]} />
              <meshStandardMaterial
                color={ringColor}
                emissive={ringColor}
                emissiveIntensity={dimmed ? 0.15 : isSelected ? 2.2 : 1.15}
                transparent
                opacity={dimmed ? 0.2 : 0.95}
              />
            </mesh>

            {/* Accessible Wheelchair Space Floor Decals */}
            {t.accessible && (
              <>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.45, 0.03, 1.08]}>
                  <planeGeometry args={[0.42, 0.42]} />
                  <meshBasicMaterial map={wcDecalTex} transparent />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.45, 0.03, 1.08]}>
                  <planeGeometry args={[0.42, 0.42]} />
                  <meshBasicMaterial map={wcDecalTex} transparent />
                </mesh>
              </>
            )}

            {/* Draped Tablecloth (LatheGeometry) */}
            <mesh geometry={clothGeo} castShadow receiveShadow>
              <meshStandardMaterial
                color={clothColor}
                roughness={0.55}
                transparent
                opacity={dimmed ? 0.35 : 1}
              />
            </mesh>

            {/* Floral Centerpiece */}
            <mesh position={[0, 0.88, 0]}>
              <sphereGeometry args={[0.2, 10, 10]} />
              <meshStandardMaterial color="#FFFBF0" roughness={0.6} />
            </mesh>

            {/* Billboard Number Badge */}
            <Html position={[0, 1.22, 0]} center distanceFactor={22}>
              <button
                type="button"
                onClick={() => onSelectTable(t.id)}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-bold shadow-sm transition-transform select-none",
                  t.closed
                    ? "border-red-600 bg-red-600 text-white"
                    : isSelected
                    ? "border-amberbrand-600 bg-amberbrand-600 text-white scale-110"
                    : "border-ivory-300 bg-ivory-50/95 text-navy-900",
                  dimmed && "opacity-30"
                )}
              >
                {formatShortTableId(t.id)}
              </button>
              {isHovered && (
                <div className="mt-1 whitespace-nowrap rounded-md bg-navy-900/95 px-2 py-0.5 text-[10px] font-medium text-ivory-50 shadow-md">
                  {formatTableLabel(t.id)} · {cat} ·{" "}
                  {t.closed ? "Closed" : activePlan ? `${seatedCount}/${t.capacity}` : `${t.capacity} seats`}
                </div>
              )}
            </Html>
          </group>
        );
      })}

      {/* Instanced Chairs (Seats + Backrests) & Plates */}
      <instancedMesh ref={chairSeatRef} args={[undefined, undefined, seatMats.length]} castShadow>
        <boxGeometry args={[0.3, 0.28, 0.3]} />
        <meshStandardMaterial color="#EFE7D6" roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={chairBackRef} args={[undefined, undefined, backMats.length]} castShadow>
        <boxGeometry args={[0.06, 0.48, 0.28]} />
        <meshStandardMaterial color="#C8A35F" metalness={0.45} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={plateMeshRef} args={[undefined, undefined, plateMats.length]}>
        <cylinderGeometry args={[0.13, 0.11, 0.02, 14]} />
        <meshStandardMaterial color="#FFFDF9" roughness={0.2} />
      </instancedMesh>

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        minPolarAngle={0.12}
        maxPolarAngle={Math.PI / 2.22}
        minAzimuthAngle={-Math.PI * 0.42}
        maxAzimuthAngle={Math.PI * 0.42}
        minDistance={8}
        maxDistance={36}
        onStart={onUserDrag}
      />

      <CameraRig
        controlsRef={controlsRef}
        desiredPos={desiredPos}
        desiredTarget={desiredTarget}
        onReached={onCameraReached}
        reducedMotion={reducedMotion}
      />

      <SnapshotCapturer
        selectedTable={selectedTable}
        tables={tables}
        onSnapshot={onSnapshot}
      />

      <EffectComposer>
        <Bloom luminanceThreshold={1.05} intensity={0.42} mipmapBlur />
        <Vignette darkness={0.32} offset={0.35} />
      </EffectComposer>
    </>
  );
};

const Hall3DPreviewPage: React.FC<Hall3DPreviewPageProps> = ({
  problem,
  derivedTables,
  activePlan,
  selectedTableId,
  onSelectTable,
  onGo2D,
}) => {
  const [cameraMode, setCameraMode] = useState<"orbit" | "top">("orbit");
  const [categoryFilter, setCategoryFilter] = useState<TableCategory | "all">("all");
  const [hoveredTableId, setHoveredTableId] = useState<string | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [desiredPos, setDesiredPos] = useState<THREE.Vector3 | null>(null);
  const [desiredTarget, setDesiredTarget] = useState<THREE.Vector3 | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const webglOk = useMemo(() => isWebGLSupported(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    []
  );

  const counts = useMemo(() => computeLegendCounts(derivedTables), [derivedTables]);
  const selectedIdx = derivedTables.findIndex((t) => t.id === selectedTableId);
  const selectedTable = selectedIdx >= 0 ? derivedTables[selectedIdx] : derivedTables[0] || null;

  const goPrevTable = useCallback(() => {
    if (!derivedTables.length) return;
    const nextIdx = selectedIdx <= 0 ? derivedTables.length - 1 : selectedIdx - 1;
    onSelectTable(derivedTables[nextIdx].id);
  }, [derivedTables, selectedIdx, onSelectTable]);

  const goNextTable = useCallback(() => {
    if (!derivedTables.length) return;
    const nextIdx = selectedIdx >= derivedTables.length - 1 ? 0 : selectedIdx + 1;
    onSelectTable(derivedTables[nextIdx].id);
  }, [derivedTables, selectedIdx, onSelectTable]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "ArrowLeft") goPrevTable();
      if (e.key === "ArrowRight") goNextTable();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goPrevTable, goNextTable]);

  const handleTopView = () => {
    setCameraMode("top");
    setDesiredPos(TOP_CAM_POS.clone());
    setDesiredTarget(TOP_TARGET.clone());
  };

  const handleResetCamera = () => {
    setCameraMode("orbit");
    setDesiredPos(DEFAULT_CAM_POS.clone());
    setDesiredTarget(DEFAULT_TARGET.clone());
  };

  const handleSelectTable = (id: string) => {
    onSelectTable(id);
    const t = derivedTables.find((x) => x.id === id);
    if (t && cameraMode === "orbit") {
      const [wx, wz] = tableToWorld(t, derivedTables);
      setDesiredPos(new THREE.Vector3(wx * 0.55, 11.5, wz + 14.5));
      setDesiredTarget(new THREE.Vector3(wx * 0.5, 0.4, wz * 0.5));
    }
  };

  const webglFallback = (
    <div className="flex-1 flex flex-col items-center justify-center bg-ivory-100 p-8 text-center space-y-3">
      <AlertTriangle className="h-8 w-8 text-amberbrand-600" />
      <h2 className="font-serif text-xl font-semibold text-navy-900">
        WebGL 3D rendering is unavailable in this browser
      </h2>
      <p className="text-sm text-navy-700/75 max-w-md">
        Enable hardware acceleration or switch to the interactive 2D hall map to inspect all 56 tables.
      </p>
      <Button onClick={onGo2D}>Open 2D Plan</Button>
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100vh-88px)] min-h-[600px]">
      {/* Toolbar */}
      <div className="border-b border-ivory-300 bg-ivory-50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-serif text-xl font-semibold text-navy-900 mr-2">
            3D Hall Preview
          </h2>
          <Button
            size="sm"
            variant={cameraMode === "orbit" ? "default" : "outline"}
            onClick={handleResetCamera}
          >
            <Compass className="h-3.5 w-3.5" /> Orbit
          </Button>
          <Button
            size="sm"
            variant={cameraMode === "top" ? "default" : "outline"}
            onClick={handleTopView}
          >
            <Layers className="h-3.5 w-3.5" /> Top view
          </Button>
          <Button size="sm" variant="outline" onClick={handleResetCamera}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset camera
          </Button>
        </div>

        {/* Computed Legend Chips */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              ["warm", `Warm table (${counts.warm})`, "border-amber-400 bg-amber-50 text-amber-950"],
              ["draughty", `Draught table (${counts.draughty})`, "border-sky-400 bg-sky-50 text-sky-950"],
              ["accessible", `Accessible table (${counts.accessible})`, "border-emerald-500 bg-emerald-50 text-emerald-950"],
              ["normal", `Regular table (${counts.normal})`, "border-ivory-300 bg-white text-navy-900"],
            ] as const
          ).map(([cat, label, cls]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(categoryFilter === cat ? "all" : cat)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-opacity",
                cls,
                categoryFilter !== "all" && categoryFilter !== cat && "opacity-45"
              )}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: RING_COLORS[cat] }}
              />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3D Viewport + 330px Right Sidebar */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0">
        <div className="relative flex-1 min-w-0 min-h-[420px] bg-navy-950">
          {!webglOk ? (
            webglFallback
          ) : (
            <WebGLErrorBoundary fallback={webglFallback}>
              <Suspense fallback={<LoadingOverlay />}>
                <Canvas
                  dpr={[1, 1.5]}
                  shadows
                  gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, preserveDrawingBuffer: true }}
                  camera={{ position: [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z], fov: 42 }}
                >
                  <Hall3DSceneContent
                    tables={derivedTables}
                    activePlan={activePlan}
                    selectedTableId={selectedTable?.id || null}
                    hoveredTableId={hoveredTableId}
                    categoryFilter={categoryFilter}
                    onSelectTable={handleSelectTable}
                    onHoverTable={setHoveredTableId}
                    controlsRef={controlsRef}
                    desiredPos={desiredPos}
                    desiredTarget={desiredTarget}
                    onCameraReached={() => {
                      setDesiredPos(null);
                      setDesiredTarget(null);
                    }}
                    onUserDrag={() => {
                      setDesiredPos(null);
                      setDesiredTarget(null);
                    }}
                    reducedMotion={reducedMotion}
                    onSnapshot={setSnapshotUrl}
                    selectedTable={selectedTable}
                  />
                </Canvas>
              </Suspense>
            </WebGLErrorBoundary>
          )}
        </div>

        <Hall3DPreviewSidebar
          table={selectedTable}
          problem={problem}
          activePlan={activePlan}
          snapshotUrl={
            snapshotUrl ||
            (selectedTable ? `/3d/table-${classifyTable(selectedTable)}.webp` : null)
          }
          onPrevTable={goPrevTable}
          onNextTable={goNextTable}
        />
      </div>
    </div>
  );
};

export default Hall3DPreviewPage;
