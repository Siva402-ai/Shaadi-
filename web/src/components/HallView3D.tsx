import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  Accessibility,
  Armchair,
  Flame,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Snowflake,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { SeatingPlan, TableDerived } from "../generated/types";
import {
  classifyTable,
  computeLegendCounts,
  formatShortTableId,
  TableCategory,
} from "../lib/hallData";

interface HallView3DProps {
  tables: TableDerived[];
  activePlan: SeatingPlan | null;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
}

const CAT_COLOR: Record<TableCategory, string> = {
  warm: "#E39534",
  draughty: "#6AB3E8",
  accessible: "#5AA86E",
  normal: "#EBE1CE",
};

function makeNumberTexture(label: string, textColor: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = textColor;
    ctx.font = "bold 56px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const InstancedChairs: React.FC<{
  tables: TableDerived[];
  toScene: (wx: number, wy: number) => [number, number];
}> = ({ tables, toScene }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const chairTransforms = useMemo(() => {
    const mats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    for (const t of tables) {
      const [sx, sz] = toScene(t.x, t.y);
      const n = Math.min(8, t.capacity);
      for (let i = 0; i < n; i += 1) {
        const ang = (i / n) * Math.PI * 2;
        dummy.position.set(sx + Math.cos(ang) * 1.12, 0.28, sz + Math.sin(ang) * 1.12);
        dummy.rotation.set(0, -ang, 0);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
    }
    return mats;
  }, [tables, toScene]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    chairTransforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
  }, [chairTransforms]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, chairTransforms.length]} castShadow>
      <boxGeometry args={[0.32, 0.48, 0.32]} />
      <meshStandardMaterial color="#D4B475" roughness={0.6} />
    </instancedMesh>
  );
};

const TableMesh: React.FC<{
  table: TableDerived;
  pos: [number, number];
  isSelected: boolean;
  onSelect: () => void;
}> = ({ table, pos, isSelected, onSelect }) => {
  const cat = classifyTable(table);
  const color = table.closed ? "#DC2626" : CAT_COLOR[cat];
  const label = formatShortTableId(table.id);

  const tex = useMemo(
    () => makeNumberTexture(label, table.closed ? "#FFFFFF" : "#0F1B33"),
    [label, table.closed]
  );

  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <group
      position={[pos[0], 0, pos[1]]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Table Top */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.85, 0.85, 0.08, 24]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
      {/* Pedestal */}
      <mesh position={[0, 0.27, 0]}>
        <cylinderGeometry args={[0.14, 0.24, 0.52, 12]} />
        <meshStandardMaterial color="#8A6826" metalness={0.3} roughness={0.5} />
      </mesh>
      {/* Number Decal */}
      <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.9, 0.9]} />
        <meshBasicMaterial map={tex} transparent />
      </mesh>
      {/* Selection Ring */}
      {isSelected && (
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.22, 1.38, 32]} />
          <meshBasicMaterial color="#C77A1A" side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

const HallView3D: React.FC<HallView3DProps> = ({
  tables,
  selectedTableId,
  onSelectTable,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const counts = useMemo(() => computeLegendCounts(tables), [tables]);

  const toScene = useMemo(() => {
    const minX = Math.min(...tables.map((t) => t.x), 3.8);
    const maxX = Math.max(...tables.map((t) => t.x), 26.2);
    const minY = Math.min(...tables.map((t) => t.y), 5.0);
    const maxY = Math.max(...tables.map((t) => t.y), 21.8);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    return (wx: number, wy: number): [number, number] => [
      (wx - midX) * 0.95,
      (wy - midY) * 0.95 + 1.2,
    ];
  }, [tables]);

  const zoomBy = (factor: number) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const cam = ctrl.object;
    const dir = cam.position.clone().sub(ctrl.target);
    dir.multiplyScalar(factor);
    const dist = dir.length();
    if (dist >= 10 && dist <= 44) {
      cam.position.copy(ctrl.target).add(dir);
      ctrl.update();
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative h-[540px] w-full overflow-hidden rounded-xl border border-ivory-300 bg-navy-950"
    >
      <Canvas shadows camera={{ position: [0, 17, 22], fov: 46 }}>
        <color attach="background" args={["#141E33"]} />
        <ambientLight intensity={0.65} color="#FFF3DC" />
        <directionalLight position={[8, 18, 10]} intensity={0.9} castShadow color="#FFE8C2" />
        <pointLight position={[-6, 4.5, -10.5]} intensity={12} color="#FFA940" />
        <pointLight position={[12.5, 4.5, 0]} intensity={10} color="#FFA940" />

        {/* Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[30, 26]} />
          <meshStandardMaterial color="#EFE6D5" roughness={0.85} />
        </mesh>

        {/* Wedding Stage (North) */}
        <mesh position={[0, 0.35, -10.6]} receiveShadow>
          <boxGeometry args={[9, 0.7, 2.4]} />
          <meshStandardMaterial color="#E6CFA3" roughness={0.5} />
        </mesh>

        {/* Dance Floor */}
        <mesh position={[0, 0.02, -8.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[8.5, 2.2]} />
          <meshStandardMaterial color="#FAF3E5" roughness={0.4} />
        </mesh>

        {/* Bar (NW) & Buffet (NE) */}
        <mesh position={[-10.5, 0.5, -10.2]}>
          <boxGeometry args={[4.5, 1.0, 1.6]} />
          <meshStandardMaterial color="#7C4507" roughness={0.6} />
        </mesh>
        <mesh position={[10.5, 0.5, -10.2]}>
          <boxGeometry args={[4.5, 1.0, 1.6]} />
          <meshStandardMaterial color="#B8934A" roughness={0.5} />
        </mesh>

        {/* North & East Heaters (emissive glow) */}
        <mesh position={[-4.5, 1.8, -12.4]}>
          <boxGeometry args={[2.8, 0.45, 0.3]} />
          <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.4} />
        </mesh>
        <mesh position={[14.4, 1.8, 0]}>
          <boxGeometry args={[0.3, 0.45, 3.2]} />
          <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.4} />
        </mesh>

        {/* Main Entrance Doors (South) */}
        <mesh position={[0, 1.1, 12.6]}>
          <boxGeometry args={[4.4, 2.2, 0.3]} />
          <meshStandardMaterial color="#6AB3E8" roughness={0.4} />
        </mesh>

        {/* West Accessible Ramp + Step-Free Green Path */}
        <mesh position={[-14.2, 0.15, 0]}>
          <boxGeometry args={[1.2, 0.3, 4.2]} />
          <meshStandardMaterial color="#5AA86E" roughness={0.6} />
        </mesh>
        <mesh position={[-12.6, 0.03, 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.5, 13.5]} />
          <meshBasicMaterial color="#4B7F52" />
        </mesh>

        {/* 56 Tables & Instanced Chairs */}
        {tables.map((t) => (
          <TableMesh
            key={t.id}
            table={t}
            pos={toScene(t.x, t.y)}
            isSelected={selectedTableId === t.id}
            onSelect={() => onSelectTable(t.id)}
          />
        ))}
        <InstancedChairs tables={tables} toScene={toScene} />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={0.2}
          maxPolarAngle={Math.PI / 2.25}
          minDistance={10}
          maxDistance={44}
        />
      </Canvas>

      {/* Top-right Zoom & Fullscreen Controls */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-lg border border-ivory-300/80 bg-ivory-50/95 p-1 shadow-sm">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => zoomBy(0.84)}
          className="rounded p-1.5 text-navy-900 hover:bg-ivory-200"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => zoomBy(1.18)}
          className="rounded p-1.5 text-navy-900 hover:bg-ivory-200"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Toggle fullscreen"
          onClick={toggleFullscreen}
          className="rounded p-1.5 text-navy-900 hover:bg-ivory-200"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Left Legend Card */}
      <div className="absolute top-3 left-3 w-52 rounded-xl border border-ivory-300/90 bg-ivory-50/95 p-3 text-xs shadow-md space-y-2">
        <div className="font-serif text-sm font-semibold text-navy-900">
          Table Legend ({counts.totalTables} tables)
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-amber-900">
            <Flame className="h-3.5 w-3.5 text-amberbrand-600" /> Warm
          </span>
          <strong>{counts.warm}</strong>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-sky-900">
            <Snowflake className="h-3.5 w-3.5 text-sky-600" /> Draughty
          </span>
          <strong>{counts.draughty}</strong>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-emerald-900">
            <Accessibility className="h-3.5 w-3.5 text-sage-600" /> Accessible
          </span>
          <strong>{counts.accessible}</strong>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-navy-800">
            <Armchair className="h-3.5 w-3.5 text-navy-700" /> Normal
          </span>
          <strong>{counts.normal}</strong>
        </div>
      </div>

      {/* Footer Verification Chip */}
      <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-ivory-300/90 bg-ivory-50/95 px-3 py-1 text-[11px] font-medium text-navy-800 shadow-sm">
        <ShieldCheck className="h-3.5 w-3.5 text-sage-600" />
        Venue labels are organizer verified
      </div>
    </div>
  );
};

export default HallView3D;
