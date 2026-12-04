import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { sceneSeats, seatFootprint } from "@/modules/spaces/scene-layout";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { visitFloorMaterial } from "@/components/visit/VisitInteriors";
import { HqArchitecture, HqLights } from "@/components/visit/HqArchitecture";
import { hqInteriorKeys } from "@/modules/spaces/imersao-hq-renovated";
import { interiorScale } from "@/modules/spaces/imersao-visit-footprint";
import type { Rect } from "@/domain/types";
import { interpolate } from "@/modules/presence/position";
import { nearestStation, roomAt, step } from "@/modules/spaces/navigation";
import { officeScene } from "@/modules/spaces/office-v1";
import type { SceneLayout } from "@/modules/spaces/scene-layout";
import { sceneMaterials, visitMaterials } from "@/scene/tokens";

import { resolveAppearance } from "./appearances";
import { AvatarFigure } from "./AvatarFigure";
import type { AvatarAppearance } from "@/domain/types";
import { avatarState, readMoveInput } from "./avatar-state";
import { remoteLabelEls, remotes } from "./remote-state";
import { getOfficeState, setOfficeState, useOffice } from "./store";
import { SceneLabels } from "./SceneLabels";
import { officeDebug } from "./debug";

const SceneLayoutContext = createContext<SceneLayout>(officeScene);
const useScene = () => useContext(SceneLayoutContext);

const CAMERA_OFFSET = new THREE.Vector3(70, 70, 70);
const WALL_HEIGHT = 1.1;
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.075);

/** One shared unit box for every wall, desk and pedestal (scaled per mesh). */
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const pedestal = new THREE.CylinderGeometry(0.3, 0.38, 0.9, 6);
const ringGeo = new THREE.RingGeometry(0.55, 0.7, 24);
const screenGeo = new THREE.BoxGeometry(0.55, 0.38, 0.05);

function useMaterial(color: string) {
  return useMemo(() => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 }), [color]);
}

/** Reuse one geometry and draw call for repeated furniture/walls. */
function Blocks({ items, material, geometry = unitBox }: { items: readonly { rect: Rect; height: number; y?: number }[]; material: THREE.Material; geometry?: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const transform = new THREE.Object3D();
    items.forEach((item, i) => {
      const width = item.rect.max.x - item.rect.min.x;
      const depth = item.rect.max.z - item.rect.min.z;
      transform.position.set(item.rect.min.x + width / 2, (item.y ?? 0) + item.height / 2, item.rect.min.z + depth / 2);
      transform.scale.set(width, item.height, depth);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return items.length > 0 ? <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow receiveShadow dispose={null} /> : null;
}

function RoomFloor({ area, kind }: { area: Rect; kind: keyof typeof sceneMaterials.zones }) {
  const material = useMemo(() => {
    const finish = ["xr_lab", "lab"].includes(kind) ? "tile" : "oak";
    const map = visitFloorMaterial(finish).map!.clone();
    map.repeat.set((area.max.x - area.min.x) / 5, (area.max.z - area.min.z) / 5);
    map.needsUpdate = true;
    const tint = new THREE.Color("#ffffff").lerp(new THREE.Color(sceneMaterials.zones[kind]), 0.34);
    return new THREE.MeshStandardMaterial({ color: tint, map, roughness: 0.88 });
  }, [area, kind]);
  useEffect(() => () => { material.map?.dispose(); material.dispose(); }, [material]);
  return <Block rect={area} height={0.05} y={-0.05} material={material} />;
}

function Block({ rect, height, y = 0, material }: { rect: Rect; height: number; y?: number; material: THREE.Material }) {
  const w = rect.max.x - rect.min.x;
  const d = rect.max.z - rect.min.z;
  return (
    <mesh
      geometry={unitBox}
      material={material}
      position={[rect.min.x + w / 2, y + height / 2, rect.min.z + d / 2]}
      scale={[w, height, d]}
      castShadow
      receiveShadow
    />
  );
}

function Floors() {
  const { layout: officeV1 } = useScene();
  const base = useMaterial(visitMaterials.corridor);
  const b = officeV1.bounds;
  return (
    <group>
      <Block rect={{ min: { x: b.min.x - 0.6, z: b.min.z - 0.6 }, max: { x: b.max.x + 0.6, z: b.max.z + 0.6 } }} height={0.3} y={-0.32} material={base} />
      {officeV1.rooms.map((r) => (
        <RoomFloor key={r.key} area={r.area} kind={r.kind} />
      ))}
    </group>
  );
}

function Walls() {
  const wall = useMaterial(visitMaterials.plaster);
  const cap = useMaterial(visitMaterials.wood);
  const { layout: officeV1, walls: officeWalls } = useScene();
  const b = officeV1.bounds;
  const t = 0.15;
  const perimeter: Rect[] = [
    { min: { x: b.min.x - t, z: b.min.z - t }, max: { x: b.max.x + t, z: b.min.z } },
    { min: { x: b.min.x - t, z: b.min.z }, max: { x: b.min.x, z: b.max.z } },
  ];
  return (
    <group>
      <Blocks items={[...officeWalls, ...perimeter].map((rect) => ({ rect, height: WALL_HEIGHT - 0.06 }))} material={wall} />
      <Blocks items={[...officeWalls, ...perimeter].map((rect) => ({ rect, height: 0.06, y: WALL_HEIGHT - 0.06 }))} material={cap} />
    </group>
  );
}

const rectangle = (x: number, z: number, w: number, d: number): Rect => ({
  min: { x, z }, max: { x: x + w, z: z + d },
});

function Furniture() {
  const wood = useMaterial(visitMaterials.wood);
  const walnut = useMaterial(visitMaterials.walnut);
  const canvas = useMaterial(visitMaterials.plaster);
  const fabric = useMaterial(visitMaterials.fabric);
  const chair = useMaterial(visitMaterials.chair);
  const metal = useMaterial(sceneMaterials.monitor);
  const plant = useMaterial(sceneMaterials.plant);
  const { furniture, plants, desks, seats, layout } = useScene();
  const counters = furniture.filter(({ key }) => key === "balcao" || key === "reception-desk");
  const tables = furniture.filter(({ kind, key }) => (kind === "desk" || kind === "table") && !counters.some((item) => item.key === key));
  const stools = sceneSeats({ desks, seats });
  const tableLegs = tables.flatMap(({ rect: { min, max }, height }) =>
    [min.x + 0.08, max.x - 0.19].flatMap((x) =>
      [min.z + 0.08, max.z - 0.19].map((z) => ({ rect: rectangle(x, z, 0.11, 0.11), height: height - 0.1 })),
    ),
  );
  const counterSlats = counters.flatMap(({ rect: { min, max }, height }) => {
    const count = Math.ceil((max.x - min.x) / 0.21);
    return Array.from({ length: count - 1 }, (_, i) => ({
      rect: rectangle(min.x + (i + 0.5) * (max.x - min.x) / count, max.z - 0.06, 0.07, Math.min(0.06, max.z - min.z)),
      height: height - 0.13,
    }));
  });
  const backrests = stools.filter((s) => s.kind !== "stool").map((s) => {
    const rect = s.facing === "west" ? rectangle(s.x + 0.20, s.z - 0.24, 0.08, 0.48)
      : s.facing === "east" ? rectangle(s.x - 0.28, s.z - 0.24, 0.08, 0.48)
      : rectangle(s.x - 0.24, s.z + (s.facing === "south" ? -0.28 : 0.20), 0.48, 0.08);
    return { rect, height: 0.43, y: 0.5 };
  });
  const sofas = furniture.filter(({ kind }) => kind === "sofa");
  const cushions = sofas.filter(({ key }) => !key.endsWith("costas")).flatMap(({ rect: { min, max }, height }) => {
    const count = Math.max(2, Math.floor((max.x - min.x) / 1.2));
    const width = (max.x - min.x) / count;
    return Array.from({ length: count }, (_, i) => ({
      rect: rectangle(min.x + i * width + 0.06, min.z + 0.07, width - 0.12, (max.z - min.z) * 0.7),
      y: height * 0.48,
      height: 0.15,
    }));
  });
  const workDesks = layout.mode === "teaching" ? [] : tables.filter(({ key }) => /ops-desk|posto|sales|finance|support|projects|legal|research|administrative/.test(key));
  return (
    <group>
      <Blocks items={tables.map(({ rect, height }) => ({ rect, height: 0.11, y: height - 0.11 }))} material={wood} geometry={bevel} />
      <Blocks items={tableLegs} material={metal} />
      <Blocks items={counters.map(({ rect, height }) => ({ rect, height: height - 0.1 }))} material={walnut} geometry={bevel} />
      <Blocks items={counterSlats} material={wood} />
      <Blocks items={counters.map(({ rect, height }) => ({ rect, height: 0.1, y: height - 0.1 }))} material={canvas} geometry={bevel} />
      <Blocks items={furniture.filter(({ kind }) => kind === "bench")} material={walnut} geometry={bevel} />
      <Blocks items={furniture.filter(({ kind }) => kind === "platform")} material={chair} geometry={bevel} />
      <Blocks items={sofas.map(({ key, rect, height }) => ({
        rect,
        height: key.endsWith("costas") ? height : height * 0.54,
      }))} material={fabric} geometry={bevel} />
      <Blocks items={sofas.filter(({ key }) => !key.endsWith("costas") && !key.endsWith("assento")).map(({ rect: { min, max }, height }) => ({
        rect: rectangle(min.x, max.z - 0.25, max.x - min.x, 0.25), y: height * 0.46, height: height * 0.54,
      }))} material={fabric} geometry={bevel} />
      <Blocks items={cushions} material={fabric} geometry={bevel} />
      <Blocks items={stools.map((s) => ({ rect: seatFootprint(s), height: 0.12, y: 0.38 }))} material={chair} geometry={bevel} />
      <Blocks items={backrests} material={chair} geometry={bevel} />
      <Blocks items={stools.flatMap((s) => [-0.22, 0.14].flatMap((dx) => [-0.22, 0.14].map((dz) => ({
        rect: rectangle(s.x + dx, s.z + dz, 0.065, 0.065), height: 0.4,
      })) ))} material={metal} />
      <Blocks items={workDesks.map(({ rect: { min, max }, height }) => ({
        rect: rectangle((min.x + max.x) / 2 - 0.22, min.z + 0.16, 0.44, 0.11), y: height + 0.16, height: 0.32,
      }))} material={metal} geometry={bevel} />
      <Blocks items={workDesks.map(({ rect: { min, max }, height }) => ({
        rect: rectangle((min.x + max.x) / 2 - 0.05, min.z + 0.18, 0.1, 0.12), y: height, height: 0.19,
      }))} material={metal} />
      {plants.map(([x, z]) => (
        <group key={x + ":" + z} position={[x, 0, z]}>
          <mesh geometry={pedestal} material={canvas} position-y={0.2} scale={[0.62, 0.46, 0.62]} />
          {[-1, 0, 1].map((leaf) => (
            <mesh key={leaf} material={plant} position={[leaf * 0.16, 0.60 + (1 - Math.abs(leaf)) * 0.15, 0]} rotation-z={leaf * -0.40} scale={[0.17, 0.37, 0.16]}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Stations() {
  const agentMat = useMaterial(sceneMaterials.agentStation);
  const infoMat = useMaterial(sceneMaterials.infoStation);
  const screenOff = useMaterial(sceneMaterials.monitor);
  const ringMat = useMaterial(sceneMaterials.highlight);
  const nearby = useOffice((s) => s.nearbyStation);
  const open = useOffice((s) => s.openStation);
  const { layout: officeV1 } = useScene();
  return (
    <group>
      {officeV1.workstations.map((w) => {
        const highlighted = nearby === w.key || open === w.key;
        const ring = highlighted ? ringMat : null;
        return (
          <group
            key={w.key}
            position={[w.position.x, 0, w.position.z]}
            onClick={(e) => {
              e.stopPropagation();
              setOfficeState({ openStation: w.key });
            }}
          >
            <mesh geometry={pedestal} material={w.kind === "agent" ? agentMat : infoMat} position={[0, 0.45, 0]} castShadow />
            <mesh geometry={screenGeo} material={screenOff} position={[0, 1.1, 0]} rotation={[0, Math.PI / 4, 0]} />
            {ring && <mesh geometry={ringGeo} material={ring} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} />}
          </group>
        );
      })}
    </group>
  );
}

function Avatar() {
  const scale = useScene().appearance === "imersao-renovated" ? interiorScale : 1;
  const profile = useOffice((s) => s.profile);

  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.position.set(avatarState.position.x, 0, avatarState.position.z);
    g.rotation.y = avatarState.heading;
  });
  return (
    <group ref={ref}>
      <group scale={scale}><AvatarFigure appearance={profile?.appearance ?? resolveAppearance("terracota")} /></group>
    </group>
  );
}

function RemoteAvatar({ userId, appearance }: { userId: string; appearance: AvatarAppearance }) {
  const ref = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useRef(new THREE.Vector3());
  const scale = useScene().appearance === "imersao-renovated" ? interiorScale : 1;
  useFrame((_, delta) => {
    const g = ref.current;
    const r = remotes.get(userId);
    const label = remoteLabelEls.get(userId);
    if (!g) return;
    if (!r?.hasPosition) {
      g.visible = false;
      if (label) label.style.display = "none";
      return;
    }
    r.x = interpolate(r.x, r.tx, delta);
    r.z = interpolate(r.z, r.tz, delta);
    r.h = r.th;
    g.visible = true;
    g.position.set(r.x, 0, r.z);
    g.rotation.y = r.h;
    if (label) {
      v.current.set(r.x, 2 * scale, r.z).project(camera);
      label.style.display = "";
      const px = Math.max(label.offsetWidth / 2 + 4, Math.min(size.width - label.offsetWidth / 2 - 4, ((v.current.x + 1) / 2) * size.width));
      label.style.transform = `translate(-50%, -100%) translate(${px}px, ${((1 - v.current.y) / 2) * size.height}px)`;
    }
  });
  return (
    <group ref={ref} visible={false}>
      <group scale={scale}><AvatarFigure appearance={appearance} /></group>
    </group>
  );
}

function RemoteAvatars() {
  const online = useOffice((s) => s.online);
  return (
    <group>
      {online
        .filter((p) => !p.isSelf)
        .map((p) => (
          <RemoteAvatar key={p.userId} userId={p.userId} appearance={p.appearance ?? resolveAppearance(p.appearanceKey)} />
        ))}
    </group>
  );
}

/** The single per-frame stepper: input → simulation → derived UI state → camera. */
function Stepper() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const labelPos = useRef(new THREE.Vector3());
  const lastTick = useRef(-1);
  const frames = useRef({ count: 0, elapsed: 0 });
  const target = useRef(new THREE.Vector3());
  const { layout: officeV1, appearance } = useScene();
  const renovated = appearance === "imersao-renovated";
  const cameraSide = useRef(1);
  const cameraOffset = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const s = getOfficeState();
    const input = readMoveInput();
    if ((input.forward !== 0 || input.right !== 0) && !s.openStation) {
      const before = avatarState.position;
      const after = step(officeV1, before, { forward: cameraSide.current * input.forward, right: cameraSide.current * input.right }, delta);
      const dx = after.x - before.x;
      const dz = after.z - before.z;
      if (dx !== 0 || dz !== 0) avatarState.heading = Math.atan2(dx, dz);
      avatarState.position = after;
      if (s.overview && (dx !== 0 || dz !== 0)) setOfficeState({ overview: false });
    }
    const room = roomAt(officeV1, avatarState.position);
    const near = nearestStation(officeV1, avatarState.position);
    if (room !== s.currentRoom || near !== s.nearbyStation) setOfficeState({ currentRoom: room, nearbyStation: near });

    // Camera follows the avatar; snaps when reduced motion is on or after "Recentralizar".
    const overview = getOfficeState().overview && officeV1.mode === "work";
    const b = officeV1.bounds;
    target.current.set(overview ? (b.min.x + b.max.x) / 2 : avatarState.position.x, 0, overview ? (b.min.z + b.max.z) / 2 : avatarState.position.z);
    const previousSide = cameraSide.current;
    if (!renovated || overview || (input.forward === 0 && input.right === 0) || lastTick.current !== s.recenterTick) {
      cameraSide.current = renovated && !overview && room === "auditorium" ? -1 : 1;
    }
    const offset = cameraOffset.current.set(CAMERA_OFFSET.x * cameraSide.current, CAMERA_OFFSET.y, CAMERA_OFFSET.z * cameraSide.current);
    const desired = target.current.clone().add(offset);
    const snap = s.reducedMotion || lastTick.current !== s.recenterTick || previousSide !== cameraSide.current;
    lastTick.current = s.recenterTick;
    if (snap) camera.position.copy(desired);
    else camera.position.lerp(desired, 1 - Math.exp(-6 * Math.min(delta, 0.05)));
    camera.lookAt(camera.position.clone().sub(offset));
    const ortho = camera as THREE.OrthographicCamera;
    const diagonal = (b.max.x - b.min.x + b.max.z - b.min.z) * Math.SQRT1_2;
    const fitZoom = Math.min(size.width / (diagonal + 8), size.height / (diagonal * Math.sqrt(1 / 3) + 8));
    const zoom = overview ? fitZoom : s.zoom;
    if (ortho.zoom !== zoom) {
      ortho.zoom = zoom;
      ortho.updateProjectionMatrix();
    }

    const label = avatarState.labelEl;
    if (label) {
      labelPos.current.set(avatarState.position.x, renovated ? 2 * interiorScale : 2, avatarState.position.z).project(camera);
      const w = size.width;
      const h = size.height;
      const px = Math.max(label.offsetWidth / 2 + 4, Math.min(w - label.offsetWidth / 2 - 4, ((labelPos.current.x + 1) / 2) * w));
      label.style.transform = `translate(-50%, -100%) translate(${px}px, ${((1 - labelPos.current.y) / 2) * h}px)`;
    }

    if (!s.sceneReady) setOfficeState({ sceneReady: true });
    if (import.meta.env.DEV) officeDebug.render = { calls: gl.info.render.calls, triangles: gl.info.render.triangles };
    if (s.showPerf) {
      frames.current.count += 1;
      frames.current.elapsed += delta;
      if (frames.current.elapsed >= 1) {
        setOfficeState({ fps: Math.round(frames.current.count / frames.current.elapsed) });
        frames.current = { count: 0, elapsed: 0 };
      }
    }
  });
  return null;
}

export default function OfficeScene({ onContextLost, scene = officeScene, paused = false }: { onContextLost: () => void; scene?: SceneLayout; paused?: boolean }) {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const quality = useOffice((s) => s.quality);
  const high = quality === "high";
  const renovated = scene.appearance === "imersao-renovated";
  const activeRoom = useOffice((state) => renovated ? state.currentRoom : null);
  const overview = useOffice((state) => renovated && state.overview);
  return (
    <Canvas
      key={quality}
      frameloop={paused ? "never" : "always"}
      orthographic
      shadows={high && !renovated}
      dpr={high ? [1, 1.5] : 1}
      gl={{ antialias: high, powerPreference: "high-performance" }}
      camera={{ position: [70, 70, 70], zoom: 42, near: 0.1, far: 400 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          // Canvas disposal also loses its context; intentional suspension is not a crash.
          if (mounted.current) onContextLost();
        });
      }}
      aria-hidden="true"
    >
      <color attach="background" args={[sceneMaterials.background]} />
      {renovated ? <HqLights /> : (
        <>
          <hemisphereLight args={[sceneMaterials.skyLight, sceneMaterials.groundLight, 1.4]} />
          <Environment resolution={64} frames={1}>
            <Lightformer intensity={1.5} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[60, 60, 1]} />
          </Environment>
          <directionalLight
            position={[12, 20, 8]}
            intensity={1.6}
            castShadow={high}
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-20}
            shadow-camera-right={20}
            shadow-camera-top={20}
            shadow-camera-bottom={-20}
          />
        </>
      )}
      <SceneLayoutContext.Provider value={scene}>
        {renovated ? (
          <HqArchitecture activeRoom={activeRoom ? hqInteriorKeys[activeRoom] ?? null : null} overview={overview} />
        ) : (
          <>
            <Floors />
            <Walls />
            <Furniture />
          </>
        )}
        <Stations />
        {scene.label && <SceneLabels scene={scene} />}
        <Avatar />
        <RemoteAvatars />
        <Stepper />
      </SceneLayoutContext.Provider>
    </Canvas>
  );
}
