import { useMemo } from "react";
import { BoxGeometry, CylinderGeometry } from "three";

import { ContactShadows } from "@/components/visit/VisitInteriors";
import type { LayoutTemplate, Rect } from "@/domain/types";
import { sceneSeats, seatFootprint, type SceneLayout } from "@/modules/spaces/scene-layout";
import { visitMaterials as finishes } from "@/scene/tokens";

type Room = LayoutTemplate["rooms"][number];
const box = new BoxGeometry();
const cylinder = new CylinderGeometry(0.5, 0.5, 1, 14);

const accents: Record<Room["kind"], string> = {
  reception: finishes.clay,
  operations: finishes.chair,
  meeting: finishes.acoustic,
  xr_lab: finishes.moss,
  lounge: finishes.clay,
  classroom: finishes.acoustic,
  group_tables: finishes.chair,
  lab: finishes.moss,
};

function Piece({
  at,
  size,
  tint,
  light = false,
  round = false,
}: {
  at: [number, number, number];
  size: [number, number, number];
  tint: string;
  light?: boolean;
  round?: boolean;
}) {
  return (
    <mesh geometry={round ? cylinder : box} position={at} scale={size}>
      {light ? (
        <meshStandardMaterial color={tint} emissive={tint} emissiveIntensity={0.48} />
      ) : (
        <meshStandardMaterial color={tint} roughness={0.78} />
      )}
    </mesh>
  );
}

function Glazing({ x, width }: { x: number; width: number }) {
  return (
    <>
      <Piece at={[x, 1.86, 0.085]} size={[width, 0.83, 0.1]} tint={finishes.frame} />
      <Piece at={[x, 1.86, 0.143]} size={[width - 0.11, 0.73, 0.04]} tint={finishes.glass} />
      <Piece at={[x, 1.86, 0.169]} size={[0.04, 0.74, 0.02]} tint={finishes.frame} />
      <Piece at={[x, 1.86, 0.169]} size={[width - 0.11, 0.04, 0.02]} tint={finishes.frame} />
      <Piece at={[x, 1.42, 0.15]} size={[width + 0.13, 0.07, 0.19]} tint={finishes.wood} />
    </>
  );
}

function Display({ width, classroom }: { width: number; classroom: boolean }) {
  const tint = classroom ? "#e2e2d5" : finishes.screen;
  return (
    <>
      <Piece at={[0, 1.86, 0.1]} size={[width, 1.04, 0.09]} tint={finishes.frame} />
      <Piece at={[0, 1.86, 0.154]} size={[width - 0.13, 0.89, 0.025]} tint={tint} />
      <Piece
        at={[-width * 0.17, 2.02, 0.17]}
        size={[width * 0.36, 0.04, 0.012]}
        tint={finishes.moss}
      />
      <Piece
        at={[width * 0.07, 1.8, 0.17]}
        size={[width * 0.53, 0.035, 0.012]}
        tint={finishes.glass}
      />
    </>
  );
}

function Backdrop({
  room,
  span,
  position,
  rotation,
  display = false,
  decorate = true,
}: {
  room: Room;
  span: number;
  position: [number, number, number];
  rotation: number;
  display?: boolean;
  decorate?: boolean;
}) {
  const accent = accents[room.kind];
  const windowWidth = Math.min(span * 0.31, 2.55);
  const screenWidth = Math.min(span * 0.57, 3.35);
  return (
    <group position={position} rotation-y={rotation}>
      <Piece at={[0, 0.85, 0]} size={[span, 0.84, 0.16]} tint={accent} />
      <Piece at={[0, 1.95, 0]} size={[span, 1.36, 0.16]} tint={finishes.plaster} />
      {display ? (
        <>
          <Display width={screenWidth} classroom={room.kind === "classroom"} />
          {[-1, 1].flatMap((side) =>
            [0, 1, 2].map((slat) => (
              <Piece
                key={side + ":" + slat}
                at={[side * (screenWidth / 2 + 0.28 + slat * 0.16), 1.78, 0.105]}
                size={[0.085, 0.94, 0.055]}
                tint={accent}
              />
            )),
          )}
        </>
      ) : decorate && span >= 3 ? (
        <>
          <Glazing x={-span * 0.23} width={windowWidth} />
          <Glazing x={span * 0.23} width={windowWidth} />
        </>
      ) : null}
    </group>
  );
}

function Rug({ area, tint }: { area: Rect; tint: string }) {
  const x = (area.min.x + area.max.x) / 2;
  const z = (area.min.z + area.max.z) / 2;
  const width = area.max.x - area.min.x;
  const depth = area.max.z - area.min.z;
  return (
    <>
      <Piece at={[x, 0.008, z]} size={[width, 0.016, depth]} tint={tint} />
      {[-1, 1].map((sign) => (
        <group key={sign}>
          <Piece
            at={[x + sign * width * 0.455, 0.019, z]}
            size={[0.025, 0.009, depth * 0.92]}
            tint={finishes.rugEdge}
          />
          <Piece
            at={[x, 0.019, z + sign * depth * 0.455]}
            size={[width * 0.92, 0.009, 0.025]}
            tint={finishes.rugEdge}
          />
        </group>
      ))}
    </>
  );
}

const isRugTable = (key: string) => /meeting-table|mesa-reuniao|lounge-table|mesa-lounge/.test(key);

export function WorkspaceDetails({ scene }: { scene: SceneLayout }) {
  const { rooms, bounds } = scene.layout;
  const footprints = useMemo(
    () => [...scene.furniture.map(({ rect }) => rect), ...sceneSeats(scene).map(seatFootprint)],
    [scene],
  );

  return (
    <>
      <ContactShadows footprints={footprints} />
      {rooms.map((room) => {
        const { min, max } = room.area;
        const cx = (min.x + max.x) / 2;
        const cz = (min.z + max.z) / 2;
        const north = min.z - bounds.min.z < 0.7;
        const west = min.x - bounds.min.x < 0.7;
        const displayNorth = room.kind === "meeting" && north;
        const displayWest = room.kind === "classroom" || (room.kind === "meeting" && !north);
        const lightWidth = Math.min((max.x - min.x) * 0.44, room.kind === "classroom" ? 4.8 : 2.5);
        return (
          <group key={room.key}>
            {north && (
              <Backdrop
                room={room}
                position={[cx, 0, min.z - 0.07]}
                span={max.x - min.x}
                rotation={0}
                display={displayNorth}
                decorate={!displayWest}
              />
            )}
            {west && (
              <Backdrop
                room={room}
                position={[min.x - 0.07, 0, cz]}
                span={max.z - min.z}
                rotation={Math.PI / 2}
                display={displayWest}
                decorate={!north}
              />
            )}
            {(room.kind === "meeting" ||
              room.kind === "classroom" ||
              room.kind === "group_tables") && (
              <group>
                <Piece at={[cx, 2.5, cz]} size={[lightWidth, 0.09, 0.13]} tint={finishes.frame} />
                <Piece
                  at={[cx, 2.45, cz]}
                  size={[lightWidth * 0.92, 0.03, 0.095]}
                  tint={finishes.fixture}
                  light
                />
              </group>
            )}
          </group>
        );
      })}
      {scene.furniture
        .filter(({ key }) => key === "balcao" || key === "reception-desk")
        .map(({ key, rect: { min, max }, height }) => {
          const x = (min.x + max.x) / 2;
          const z = (min.z + max.z) / 2;
          return (
            <group key={key}>
              <Piece at={[x, height + 0.03, z]} size={[0.34, 0.06, 0.28]} tint={finishes.frame} />
              <Piece at={[x, height + 0.2, z]} size={[0.48, 0.3, 0.08]} tint={finishes.frame} />
              <Piece
                at={[x, height + 0.2, z + 0.044]}
                size={[0.41, 0.23, 0.015]}
                tint={finishes.screen}
              />
              {[-1, 1].map((side) => (
                <group key={side} position={[x + side * (max.x - min.x) * 0.26, 0, z]}>
                  <Piece
                    at={[0, 2.53, 0]}
                    size={[0.025, 0.37, 0.025]}
                    tint={finishes.frame}
                    round
                  />
                  <Piece at={[0, 2.33, 0]} size={[0.36, 0.14, 0.36]} tint={finishes.frame} round />
                  <Piece
                    at={[0, 2.25, 0]}
                    size={[0.27, 0.035, 0.27]}
                    tint={finishes.fixture}
                    light
                    round
                  />
                </group>
              ))}
            </group>
          );
        })}
      {scene.furniture
        .filter(({ key }) => isRugTable(key))
        .map(({ key, rect: { min, max } }) => (
          <Rug
            key={key}
            area={{
              min: { x: min.x - 0.44, z: min.z - 0.55 },
              max: { x: max.x + 0.44, z: max.z + 0.55 },
            }}
            tint={
              key.startsWith("lounge") || key.endsWith("lounge")
                ? finishes.rugClay
                : finishes.rugSlate
            }
          />
        ))}
    </>
  );
}
