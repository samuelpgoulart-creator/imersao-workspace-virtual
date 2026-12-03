import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect } from "react";
import type { OrthographicCamera } from "three";

import type { Rect } from "@/domain/types";
import { visitRooms, visitScene, type VisitRoom } from "@/modules/spaces/imersao-visit-v1";
import { sceneMaterials } from "@/scene/tokens";

type VisitSceneProps = {
  selected: VisitRoom;
  onSelect: (room: VisitRoom) => void;
  onContextLost: () => void;
};

function Box({ at, size, color }: {
  at: [number, number, number];
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.86} />
    </mesh>
  );
}

function RectBox({ area, height, color, base = 0 }: { area: Rect; height: number; color: string; base?: number }) {
  const width = area.max.x - area.min.x;
  const depth = area.max.z - area.min.z;
  return <Box at={[area.min.x + width / 2, base + height / 2, area.min.z + depth / 2]} size={[width, height, depth]} color={color} />;
}

function FitView({ onContextLost }: { onContextLost: () => void }) {
  const { camera, size, gl, invalidate } = useThree();
  useLayoutEffect(() => {
    const orthographic = camera as OrthographicCamera;
    orthographic.zoom = Math.min(size.width / 31, size.height / 23);
    orthographic.updateProjectionMatrix();
    invalidate();
  }, [camera, invalidate, size.height, size.width]);

  useEffect(() => {
    const lost = (event: Event) => { event.preventDefault(); onContextLost(); };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => gl.domElement.removeEventListener("webglcontextlost", lost);
  }, [gl, onContextLost]);
  return null;
}

export default function VisitScene({ selected, onSelect, onContextLost }: VisitSceneProps) {
  const { layout, walls, furniture, seats, plants } = visitScene;
  return (
    <Canvas
      orthographic
      aria-hidden="true"
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [21, 24, 23], zoom: 20, near: 0.1, far: 180 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={[sceneMaterials.background]} />
      <hemisphereLight args={[sceneMaterials.skyLight, sceneMaterials.groundLight, 1.55]} />
      <directionalLight position={[8, 15, 6]} intensity={2.15} />
      <FitView onContextLost={onContextLost} />
      <OrbitControls enablePan={false} enableDamping={false} minPolarAngle={0.32} maxPolarAngle={1.24} minZoom={7} maxZoom={52} />
      <RectBox area={layout.bounds} height={0.48} base={-0.52} color={sceneMaterials.floor} />
      {visitRooms.map((room) => (
        <group key={room.key} onClick={(event) => {
          if (event.delta > 4) return;
          event.stopPropagation();
          onSelect(room);
        }}>
          <RectBox area={room.area} height={0.06} base={-0.06} color={sceneMaterials.zones[room.kind]} />
        </group>
      ))}
      {walls.map((wall) => <RectBox key={wall.min.x + ":" + wall.min.z} area={wall} height={1.05} color={sceneMaterials.wallLow} />)}
      {furniture.map((item) => {
        const color = item.kind === "sofa" ? sceneMaterials.furnitureFabric : sceneMaterials.furnitureWood;
        if (item.kind !== "table") return <RectBox key={item.key} area={item.rect} height={item.height} color={color} />;
        const { min, max } = item.rect;
        return (
          <group key={item.key}>
            <RectBox area={item.rect} height={0.14} base={item.height - 0.14} color={color} />
            {[min.x + 0.2, max.x - 0.2].flatMap((x) => [min.z + 0.2, max.z - 0.2].map((z) => (
              <Box key={x + ":" + z} at={[x, (item.height - 0.14) / 2, z]} size={[0.15, item.height - 0.14, 0.15]} color={color} />
            )))}
          </group>
        );
      })}
      {seats?.map(({ x, z, facing }) => (
        <group key={x + ":" + z}>
          <Box at={[x, 0.35, z]} size={[0.65, 0.7, 0.67]} color={sceneMaterials.furnitureFabric} />
          <Box at={[x, 0.83, z + (facing === "south" ? -0.28 : 0.28)]} size={[0.65, 0.5, 0.12]} color={sceneMaterials.furnitureFabric} />
        </group>
      ))}
      {plants.map(([x, z]) => (
        <group key={x + ":" + z} position={[x, 0, z]}>
          <mesh position-y={0.23}>
            <cylinderGeometry args={[0.32, 0.24, 0.46, 8]} />
            <meshStandardMaterial color={sceneMaterials.furnitureWood} />
          </mesh>
          <mesh position-y={0.75}>
            <icosahedronGeometry args={[0.57, 0]} />
            <meshStandardMaterial color={sceneMaterials.plant} flatShading />
          </mesh>
        </group>
      ))}
      <mesh position={[selected.spawn.x, 0.035, selected.spawn.z]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.46, 0.7, 40]} />
        <meshBasicMaterial color={sceneMaterials.highlight} />
      </mesh>
      <mesh position={[selected.spawn.x, 0.11, selected.spawn.z]}>
        <sphereGeometry args={[0.24, 12, 8]} />
        <meshBasicMaterial color={sceneMaterials.monitor} />
      </mesh>
    </Canvas>
  );
}
