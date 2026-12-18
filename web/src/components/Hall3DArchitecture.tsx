import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

function makeMarbleTileTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#EDE3D2";
    ctx.fillRect(0, 0, 512, 512);
    // Subtle warm marble veining
    ctx.strokeStyle = "rgba(196, 174, 140, 0.28)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath();
      const y0 = (i * 37) % 512;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(160, y0 + 25, 340, y0 - 20, 512, y0 + 12);
      ctx.stroke();
    }
    // Tile grout lines (2x2 tiles per repeat)
    ctx.strokeStyle = "rgba(180, 152, 108, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.strokeRect(256, 0, 256, 256);
    ctx.strokeRect(0, 256, 256, 256);
    ctx.strokeRect(256, 256, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 8);
  return tex;
}

function makeDuskSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#1C1E3C");
    grad.addColorStop(0.55, "#4E3258");
    grad.addColorStop(0.85, "#B66642");
    grad.addColorStop(1, "#E59852");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Snowy bare-tree silhouettes
    ctx.strokeStyle = "#1A182B";
    ctx.lineCap = "round";
    const drawTree = (tx: number, h: number) => {
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(tx, 256);
      ctx.lineTo(tx, 256 - h);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      for (let b = 0; b < 5; b += 1) {
        const by = 256 - h * (0.45 + b * 0.12);
        const dir = b % 2 === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(tx, by);
        ctx.lineTo(tx + dir * 28, by - 26);
        ctx.stroke();
      }
    };
    [70, 165, 290, 395, 470].forEach((tx, i) => drawTree(tx, 120 + (i % 3) * 28));
  }
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function makeDanceFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#C9BEA9";
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "#D4A34A";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 464, 208);
    // Subtle diamond inlay
    ctx.strokeStyle = "rgba(212, 163, 74, 0.45)";
    ctx.beginPath();
    ctx.moveTo(256, 32);
    ctx.lineTo(460, 128);
    ctx.lineTo(256, 224);
    ctx.lineTo(52, 128);
    ctx.closePath();
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

const PottedPlant: React.FC<{ pos: [number, number, number] }> = ({ pos }) => (
  <group position={pos}>
    <mesh position={[0, 0.25, 0]} castShadow>
      <cylinderGeometry args={[0.28, 0.2, 0.5, 16]} />
      <meshStandardMaterial color="#C89B42" metalness={0.55} roughness={0.3} />
    </mesh>
    <mesh position={[0, 0.65, 0]} castShadow>
      <dodecahedronGeometry args={[0.42, 1]} />
      <meshStandardMaterial color="#3E6B42" roughness={0.75} />
    </mesh>
    <mesh position={[0.14, 0.85, 0.08]}>
      <sphereGeometry args={[0.11, 8, 8]} />
      <meshStandardMaterial color="#FFFDF7" roughness={0.5} />
    </mesh>
    <mesh position={[-0.14, 0.82, -0.06]}>
      <sphereGeometry args={[0.1, 8, 8]} />
      <meshStandardMaterial color="#FFFDF7" roughness={0.5} />
    </mesh>
  </group>
);

const Chandelier: React.FC<{ pos: [number, number, number] }> = ({ pos }) => (
  <group position={pos}>
    <mesh position={[0, 0.6, 0]}>
      <cylinderGeometry args={[0.03, 0.03, 1.2, 8]} />
      <meshStandardMaterial color="#D4A34A" metalness={0.7} roughness={0.25} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[1.2, 0.06, 12, 32]} />
      <meshStandardMaterial
        color="#FFE29A"
        emissive="#FFBE55"
        emissiveIntensity={1.6}
        roughness={0.2}
      />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.18, 0]}>
      <torusGeometry args={[0.75, 0.04, 10, 24]} />
      <meshStandardMaterial
        color="#FFE29A"
        emissive="#FFBE55"
        emissiveIntensity={1.4}
        roughness={0.2}
      />
    </mesh>
    <pointLight position={[0, -0.3, 0]} intensity={8} distance={14} color="#FFD28A" />
  </group>
);

const HeaterStrip: React.FC<{
  pos: [number, number, number];
  rotY?: number;
  reducedMotion: boolean;
}> = ({ pos, rotY = 0, reducedMotion }) => {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (!matRef.current || reducedMotion) return;
    matRef.current.emissiveIntensity = 1.6 + Math.sin(clock.getElapsedTime() * 2.4) * 0.25;
  });
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh>
        <boxGeometry args={[1.6, 0.26, 0.14]} />
        <meshStandardMaterial color="#2D2926" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.08]}>
        <planeGeometry args={[1.4, 0.16]} />
        <meshStandardMaterial
          ref={matRef}
          color="#FF9B3D"
          emissive="#FF6A00"
          emissiveIntensity={1.7}
        />
      </mesh>
    </group>
  );
};

export const Hall3DArchitecture: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const marbleTex = useMemo(() => makeMarbleTileTexture(), []);
  const skyTex = useMemo(() => makeDuskSkyTexture(), []);
  const danceTex = useMemo(() => makeDanceFloorTexture(), []);
  const draughtRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!draughtRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    draughtRef.current.position.z = 10.6 - ((t * 0.9) % 1.8);
  });

  return (
    <group>
      {/* Polished Cream-Marble Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 24]} />
        <meshStandardMaterial map={marbleTex} roughness={0.25} metalness={0.08} />
      </mesh>

      {/* Dusk Night Sky Backdrops outside West & East Windows */}
      <mesh position={[-14.6, 3.0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[24, 6.5]} />
        <meshBasicMaterial map={skyTex} />
      </mesh>
      <mesh position={[14.6, 3.0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[24, 6.5]} />
        <meshBasicMaterial map={skyTex} />
      </mesh>

      {/* North Wall + Gold Pilasters */}
      <mesh position={[0, 2.75, -12]} receiveShadow>
        <boxGeometry args={[28.4, 5.5, 0.45]} />
        <meshStandardMaterial color="#EAE0D0" roughness={0.6} />
      </mesh>
      {[-10, -5, 5, 10].map((px) => (
        <mesh key={px} position={[px, 2.75, -11.72]}>
          <boxGeometry args={[0.35, 5.4, 0.14]} />
          <meshStandardMaterial color="#DFC99B" metalness={0.35} roughness={0.4} />
        </mesh>
      ))}

      {/* West & East Cutaway Walls with Window Openings */}
      {[-14, 14].map((wx, sideIdx) => (
        <group key={wx} position={[wx, 0, 0]}>
          {/* Lower dado */}
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[0.45, 1.1, 24]} />
            <meshStandardMaterial color="#E6D9C5" roughness={0.65} />
          </mesh>
          {/* Upper header */}
          <mesh position={[0, 4.9, 0]}>
            <boxGeometry args={[0.45, 1.2, 24]} />
            <meshStandardMaterial color="#E6D9C5" roughness={0.65} />
          </mesh>
          {/* Window mullions */}
          {[-11.5, -5.5, 0, 5.5, 11.5].map((mz) => (
            <mesh key={mz} position={[0, 2.75, mz]}>
              <boxGeometry args={[0.5, 3.6, 0.85]} />
              <meshStandardMaterial color="#DFD1BA" roughness={0.6} />
            </mesh>
          ))}
          {/* Glowing window panes */}
          {[-8.5, -2.75, 2.75, 8.5].map((wz) => (
            <mesh key={wz} position={[0, 2.7, wz]} rotation={[0, sideIdx === 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
              <planeGeometry args={[4.6, 3.1]} />
              <meshStandardMaterial
                color="#7B6A88"
                emissive="#E59852"
                emissiveIntensity={0.22}
                transparent
                opacity={0.28}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Low South Cutaway Wall (~1m) + Double Wooden Doors */}
      <mesh position={[-7.9, 0.5, 12]}>
        <boxGeometry args={[12.2, 1.0, 0.45]} />
        <meshStandardMaterial color="#E4D6C0" roughness={0.6} />
      </mesh>
      <mesh position={[7.9, 0.5, 12]}>
        <boxGeometry args={[12.2, 1.0, 0.45]} />
        <meshStandardMaterial color="#E4D6C0" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.65, 12]}>
        <boxGeometry args={[3.4, 1.3, 0.38]} />
        <meshStandardMaterial color="#59351F" roughness={0.45} />
      </mesh>
      {/* Door brass handles */}
      <mesh position={[-0.18, 0.7, 11.78]}>
        <boxGeometry args={[0.06, 0.35, 0.06]} />
        <meshStandardMaterial color="#E5B95C" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0.18, 0.7, 11.78]}>
        <boxGeometry args={[0.06, 0.35, 0.06]} />
        <meshStandardMaterial color="#E5B95C" metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Wall Sconces (emissive warm glow) */}
      {[
        [-7.5, 3.2, -11.7],
        [-2.5, 3.2, -11.7],
        [2.5, 3.2, -11.7],
        [7.5, 3.2, -11.7],
      ].map(([sx, sy, sz], i) => (
        <mesh key={i} position={[sx, sy, sz]}>
          <capsuleGeometry args={[0.09, 0.28, 6, 12]} />
          <meshStandardMaterial color="#FFE2A3" emissive="#FFBA52" emissiveIntensity={1.5} />
        </mesh>
      ))}

      {/* NORTH STAGE (Platform + Triple Arch + Cream Sofa + Floral Vases) */}
      <group position={[0, 0, -10.3]}>
        <mesh position={[0, 0.22, 0]} receiveShadow>
          <boxGeometry args={[8.4, 0.44, 2.6]} />
          <meshStandardMaterial color="#EDE4D5" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.1, 1.45]}>
          <boxGeometry args={[6.2, 0.2, 0.45]} />
          <meshStandardMaterial color="#E5DAC8" roughness={0.4} />
        </mesh>
        {/* Triple-Arch Backdrop */}
        {[-2.1, 0, 2.1].map((ax, idx) => (
          <group key={ax} position={[ax, 1.55, -1.15]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry
                args={[idx === 1 ? 1.25 : 0.88, idx === 1 ? 1.25 : 0.88, 0.12, 28, 1, false, -Math.PI / 2, Math.PI]}
              />
              <meshStandardMaterial color="#FBF6EE" emissive="#FFD58A" emissiveIntensity={0.45} />
            </mesh>
            <mesh position={[0, -0.55, 0]}>
              <boxGeometry args={[idx === 1 ? 2.5 : 1.76, 1.1, 0.12]} />
              <meshStandardMaterial color="#FBF6EE" emissive="#FFD58A" emissiveIntensity={0.3} />
            </mesh>
            {/* Gold Arch Rim */}
            <mesh position={[0, 0, 0.08]}>
              <torusGeometry args={[idx === 1 ? 1.25 : 0.88, 0.04, 8, 28, Math.PI]} />
              <meshStandardMaterial color="#D4A34A" metalness={0.7} roughness={0.25} />
            </mesh>
          </group>
        ))}
        {/* Cream Sofa (in front of backdrop) */}
        <mesh position={[0, 0.66, 0.1]} castShadow>
          <boxGeometry args={[2.1, 0.42, 0.82]} />
          <meshStandardMaterial color="#FBF6EE" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.98, -0.22]}>
          <boxGeometry args={[2.0, 0.52, 0.18]} />
          <meshStandardMaterial color="#FBF6EE" roughness={0.65} />
        </mesh>
        <PottedPlant pos={[-2.9, 0.44, 0.4]} />
        <PottedPlant pos={[2.9, 0.44, 0.4]} />
        <PottedPlant pos={[-4.5, 0, 0.8]} />
        <PottedPlant pos={[4.5, 0, 0.8]} />
      </group>

      {/* DANCE FLOOR (Inlaid gold-bordered panel between Stage and Row 1) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, -7.1]} receiveShadow>
        <planeGeometry args={[6.8, 2.9]} />
        <meshStandardMaterial map={danceTex} roughness={0.22} metalness={0.12} />
      </mesh>

      {/* NORTH-WEST BAR (Counter + Backlit Shelf + 3 Stools) */}
      <group position={[-10.4, 0, -9.8]}>
        <mesh position={[0, 0.55, 0.8]} castShadow>
          <boxGeometry args={[3.8, 1.1, 0.85]} />
          <meshStandardMaterial color="#6D452B" roughness={0.5} />
        </mesh>
        {/* Warm Under-glow */}
        <mesh position={[0, 0.12, 1.25]}>
          <planeGeometry args={[3.6, 0.15]} />
          <meshStandardMaterial color="#FFBA52" emissive="#FF9E2C" emissiveIntensity={1.5} />
        </mesh>
        {/* Backlit Bottle Alcove + Shelves + Bottles */}
        <mesh position={[0, 1.8, -1.35]}>
          <boxGeometry args={[3.4, 2.8, 0.25]} />
          <meshStandardMaterial color="#3B2416" emissive="#FFA63D" emissiveIntensity={0.45} />
        </mesh>
        {[1.15, 1.75, 2.35].map((sy) => (
          <group key={sy} position={[0, sy, -1.16]}>
            <mesh>
              <boxGeometry args={[3.0, 0.05, 0.2]} />
              <meshStandardMaterial color="#D4A34A" metalness={0.6} roughness={0.3} />
            </mesh>
            {[-1.1, -0.65, -0.2, 0.25, 0.7, 1.1].map((bx, bi) => (
              <mesh key={bx} position={[bx, 0.18, 0]}>
                <cylinderGeometry args={[0.05, 0.06, 0.28, 8]} />
                <meshStandardMaterial
                  color={bi % 2 === 0 ? "#F59E0B" : "#E6CFA3"}
                  emissive={bi % 2 === 0 ? "#FF9E2C" : "#FFD58A"}
                  emissiveIntensity={0.8}
                />
              </mesh>
            ))}
          </group>
        ))}
        {/* 3 Bar Stools */}
        {[-1.1, 0, 1.1].map((sx) => (
          <mesh key={sx} position={[sx, 0.38, 1.65]}>
            <cylinderGeometry args={[0.2, 0.16, 0.76, 12]} />
            <meshStandardMaterial color="#C8A96A" metalness={0.4} roughness={0.4} />
          </mesh>
        ))}
        <PottedPlant pos={[-2.3, 0, 0.4]} />
      </group>

      {/* NORTH-EAST BUFFET (Marble Counter + 5 Chafing Dishes) */}
      <group position={[10.1, 0, -9.7]} rotation={[0, -0.22, 0]}>
        <mesh position={[0, 0.5, 0]} castShadow>
          <boxGeometry args={[5.2, 1.0, 1.1]} />
          <meshStandardMaterial color="#F2ECE1" roughness={0.25} metalness={0.1} />
        </mesh>
        {[-1.8, -0.9, 0, 0.9, 1.8].map((dx) => (
          <mesh key={dx} position={[dx, 1.12, 0]}>
            <boxGeometry args={[0.58, 0.24, 0.42]} />
            <meshStandardMaterial color="#D6D3CE" metalness={0.85} roughness={0.2} />
          </mesh>
        ))}
        <PottedPlant pos={[2.9, 0, 0.3]} />
      </group>

      {/* 2 CHANDELIERS */}
      <Chandelier pos={[-5.2, 4.6, -9.0]} />
      <Chandelier pos={[5.2, 4.6, -9.0]} />

      {/* NORTH & EAST HEATERS */}
      <HeaterStrip pos={[8.2, 4.1, -11.7]} reducedMotion={reducedMotion} />
      <HeaterStrip pos={[13.7, 3.8, -6.2]} rotY={-Math.PI / 2} reducedMotion={reducedMotion} />
      <HeaterStrip pos={[13.7, 3.8, 0.8]} rotY={-Math.PI / 2} reducedMotion={reducedMotion} />

      {/* WEST ACCESSIBLE RAMP + GREEN STEP-FREE PATH */}
      <group position={[-12.6, 0, -1.6]}>
        <mesh position={[0, 0.14, 0]} rotation={[0.04, 0, 0]} receiveShadow>
          <boxGeometry args={[1.6, 0.24, 7.6]} />
          <meshStandardMaterial color="#5DA164" roughness={0.7} />
        </mesh>
        {/* Gold handrail */}
        <mesh position={[0.78, 0.65, 0]}>
          <boxGeometry args={[0.06, 0.06, 7.6]} />
          <meshStandardMaterial color="#D4A34A" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Glowing green step-free floor strip toward accessible tables */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.4, 0.02, 1.4]}>
          <planeGeometry args={[1.5, 0.32]} />
          <meshStandardMaterial color="#4ADE80" emissive="#22C55E" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* COLD-DRAUGHT STREAKS NEAR SOUTH DOORS */}
      <group ref={draughtRef} position={[0, 0.18, 10.2]}>
        {[-0.9, 0, 0.9].map((dx) => (
          <mesh key={dx} position={[dx, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.14, 1.4]} />
            <meshBasicMaterial color="#7DD3FC" transparent opacity={0.35} />
          </mesh>
        ))}
      </group>

      {/* CORNER & ENTRANCE POTTED PLANTS */}
      <PottedPlant pos={[-12.8, 0, 10.4]} />
      <PottedPlant pos={[12.8, 0, 10.4]} />
      <PottedPlant pos={[-2.4, 0, 11.1]} />
      <PottedPlant pos={[2.4, 0, 11.1]} />
    </group>
  );
};
