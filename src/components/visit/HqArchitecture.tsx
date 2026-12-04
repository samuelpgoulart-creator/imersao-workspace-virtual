import { useEffect, useMemo } from "react";
import { Shape, ShapeGeometry } from "three";

import type { Rect, Vec2 } from "@/domain/types";
import {
  publicHq,
  publicVisitExtension,
  publicVisitRooms,
} from "@/modules/spaces/imersao-public-visit";
import {
  visitAuditoriumKey,
  visitRoomPolygon,
  visitRoomWalls,
  type VisitWall,
} from "@/modules/spaces/imersao-visit-footprint";
import { visitMaterials } from "@/scene/tokens";

import { FloorContact, VisitInterior, visitFloorMaterial, visitInterior } from "./VisitInteriors";

const roomShells = publicVisitRooms.map((room) => {
  const auditorium = room.key === visitAuditoriumKey;
  return {
    room,
    polygon: visitRoomPolygon(room.area, auditorium),
    walls: visitRoomWalls(room.area, auditorium),
  };
});
const extensionPolygon = visitRoomPolygon(publicVisitExtension, true);
const extensionEdges = extensionPolygon.map((from, i) => ({
  from,
  to: extensionPolygon[(i + 1) % extensionPolygon.length]!,
  high: false,
}));

function Section({
  wall,
  base,
  height,
  tone,
  thickness = 0.22,
}: {
  wall: VisitWall;
  base: number;
  height: number;
  tone: string;
  thickness?: number;
}) {
  const { from, to } = wall;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return (
    <mesh
      position={[(from.x + to.x) / 2, base + height / 2, (from.z + to.z) / 2]}
      rotation-y={-Math.atan2(dz, dx)}
    >
      <boxGeometry args={[Math.hypot(dx, dz) + 0.08, height, thickness]} />
      <meshStandardMaterial color={tone} roughness={0.83} />
    </mesh>
  );
}

function TallWall({ wall, accent }: { wall: VisitWall; accent: string }) {
  return (
    <>
      <Section wall={wall} base={0.41} height={1.41} tone={accent} />
      <Section wall={wall} base={1.82} height={2.84} tone={visitMaterials.plaster} />
    </>
  );
}

function Floor({
  points,
  finish,
  elevation,
}: {
  points: Vec2[];
  finish?: string;
  elevation: number;
}) {
  const geometry = useMemo(() => {
    const shape = new Shape();
    const [first, ...rest] = points;
    shape.moveTo(first!.x, -first!.z);
    for (const p of rest) shape.lineTo(p.x, -p.z);
    shape.closePath();
    const geometry = new ShapeGeometry(shape);
    const positions = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, positions.getX(i) / 5, positions.getY(i) / 5);
    return geometry;
  }, [points]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh position-y={elevation} rotation-x={-Math.PI / 2} geometry={geometry}>
      {finish ? (
        <primitive attach="material" object={visitFloorMaterial(finish)} />
      ) : (
        <meshStandardMaterial color={visitMaterials.corridor} roughness={0.88} />
      )}
    </mesh>
  );
}

function Platform({ bounds }: { bounds: Rect }) {
  const { min, max } = bounds;
  return (
    <>
      <mesh position={[(min.x + max.x) / 2, -0.29, (min.z + max.z) / 2]}>
        <boxGeometry args={[max.x - min.x, 0.46, max.z - min.z]} />
        <meshStandardMaterial color={visitMaterials.corridor} roughness={0.88} />
      </mesh>
      <Floor points={extensionPolygon} elevation={-0.063} />
      {extensionEdges.map((wall, index) => (
        <Section
          key={index}
          wall={wall}
          base={-0.52}
          height={0.46}
          tone={visitMaterials.corridor}
        />
      ))}
    </>
  );
}

export function InteriorLights() {
  return (
    <>
      <hemisphereLight args={[visitMaterials.sky, visitMaterials.bounce, 2.05]} />
      <directionalLight position={[-12, 20, 15]} color={visitMaterials.sun} intensity={2.4} />
      <directionalLight position={[9, 10, -13]} color={visitMaterials.fill} intensity={0.45} />
    </>
  );
}

export function HqArchitecture({
  activeRoom,
  overview,
}: {
  activeRoom: string | null;
  overview: boolean;
}) {
  return (
    <>
      <Platform bounds={publicHq.bounds} />
      {roomShells.map(({ room, polygon, walls }) => {
        const variant = visitInterior(room);
        const showWalls = overview ? room.key !== visitAuditoriumKey : activeRoom === room.key;
        return (
          <group key={room.key}>
            <Floor points={polygon} finish={variant.finish} elevation={0} />
            {walls.map((wall, index) => (
              <group key={index}>
                <Section wall={wall} base={0} height={0.41} tone={variant.accent} />
                {showWalls && wall.high && <TallWall wall={wall} accent={variant.accent} />}
              </group>
            ))}
            <FloorContact room={room} />
            <VisitInterior room={room} showWalls={showWalls} />
          </group>
        );
      })}
    </>
  );
}
