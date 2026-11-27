import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createContext, useContext, useMemo, useRef } from "react";
import * as THREE from "three";

import type { Rect } from "@/domain/types";
import { interpolate } from "@/modules/presence/position";
import { nearestStation, roomAt, step } from "@/modules/spaces/navigation";
import { officeScene } from "@/modules/spaces/office-v1";
import type { SceneLayout } from "@/modules/spaces/scene-layout";
import { sceneMaterials } from "@/scene/tokens";

import { appearancePresets } from "./appearances";
import { avatarState, readMoveInput } from "./avatar-state";
import { remoteLabelEls, remotes } from "./remote-state";
import { getOfficeState, setOfficeState, useOffice } from "./store";

const SceneLayoutContext = createContext<SceneLayout>(officeScene);
const useScene = () => useContext(SceneLayoutContext);

const CAMERA_OFFSET = new THREE.Vector3(20, 20, 20);
const WALL_HEIGHT = 1.1;

/** One shared unit box for every wall, desk and pedestal (scaled per mesh). */
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const avatarBody = new THREE.CapsuleGeometry(0.3, 0.6, 4, 8);
const avatarHead = new THREE.SphereGeometry(0.22, 12, 8);
const pedestal = new THREE.CylinderGeometry(0.3, 0.38, 0.9, 6);
const ringGeo = new THREE.RingGeometry(0.55, 0.7, 24);
const screenGeo = new THREE.BoxGeometry(0.55, 0.38, 0.05);

function useMaterial(color: string) {
  return useMemo(() => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 }), [color]);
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
  const mats = {
    reception: useMaterial(sceneMaterials.zones.reception),
    operations: useMaterial(sceneMaterials.zones.operations),
    meeting: useMaterial(sceneMaterials.zones.meeting),
    xr_lab: useMaterial(sceneMaterials.zones.xr_lab),
    lounge: useMaterial(sceneMaterials.zones.lounge),
    classroom: useMaterial(sceneMaterials.zones.classroom),
    group_tables: useMaterial(sceneMaterials.zones.group_tables),
    lab: useMaterial(sceneMaterials.zones.lab),
  } as const;
  const { layout: officeV1 } = useScene();
  const base = useMaterial(sceneMaterials.floor);
  const b = officeV1.bounds;
  return (
    <group>
      <Block rect={{ min: { x: b.min.x - 0.6, z: b.min.z - 0.6 }, max: { x: b.max.x + 0.6, z: b.max.z + 0.6 } }} height={0.3} y={-0.32} material={base} />
      {officeV1.rooms.map((r) => (
        <Block key={r.key} rect={r.area} height={0.04} y={-0.04} material={mats[r.kind as keyof typeof mats] ?? base} />
      ))}
    </group>
  );
}

function Walls() {
  const wall = useMaterial(sceneMaterials.wallLow);
  const { layout: officeV1, walls: officeWalls } = useScene();
  const b = officeV1.bounds;
  const t = 0.15;
  const perimeter: Rect[] = [
    { min: { x: b.min.x - t, z: b.min.z - t }, max: { x: b.max.x + t, z: b.min.z } },
    { min: { x: b.min.x - t, z: b.min.z }, max: { x: b.min.x, z: b.max.z } },
  ];
  return (
    <group>
      {[...officeWalls, ...perimeter].map((r, i) => (
        <Block key={i} rect={r} height={WALL_HEIGHT} material={wall} />
      ))}
    </group>
  );
}

function Furniture() {
  const wood = useMaterial(sceneMaterials.furnitureWood);
  const fabric = useMaterial(sceneMaterials.furnitureFabric);
  const platform = useMaterial("#5f8f86");
  const plant = useMaterial(sceneMaterials.plant);
  const { furniture: officeFurniture, plants } = useScene();
  return (
    <group>
      {officeFurniture.map((f) => (
        <Block key={f.key} rect={f.rect} height={f.height} material={f.kind === "sofa" ? fabric : f.kind === "platform" ? platform : wood} />
      ))}
      {plants.map(([x, z], i) => (
        <mesh key={i} geometry={pedestal} material={plant} position={[x ?? 0, 0.45, z ?? 0]} scale={[1, 1.4, 1]} castShadow />
      ))}
    </group>
  );
}

function Stations() {
  const agentMat = useMaterial("#9aa0a8");
  const infoMat = useMaterial("#e0c48a");
  const screenOff = useMaterial("#1c1f24");
  const ringMat = useMaterial("#f5f1e6");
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
  const profile = useOffice((s) => s.profile);
  const body = useMaterial(profile?.appearance.bodyColor ?? "#888888");
  const accent = useMaterial(profile?.appearance.accentColor ?? "#ffffff");
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.position.set(avatarState.position.x, 0, avatarState.position.z);
    g.rotation.y = avatarState.heading;
  });
  return (
    <group ref={ref}>
      <mesh geometry={avatarBody} material={body} position={[0, 0.6, 0]} castShadow />
      <mesh geometry={avatarHead} material={accent} position={[0, 1.32, 0]} castShadow />
      <mesh geometry={unitBox} material={accent} position={[0, 0.75, 0.28]} scale={[0.18, 0.12, 0.08]} />
    </group>
  );
}

function RemoteAvatar({ userId, appearanceKey }: { userId: string; appearanceKey: string }) {
  const preset = appearancePresets.find((p) => p.key === appearanceKey) ?? appearancePresets[0]!;
  const body = useMaterial(preset.appearance.bodyColor);
  const accent = useMaterial(preset.appearance.accentColor);
  const ref = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useRef(new THREE.Vector3());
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
      v.current.set(r.x, 2, r.z).project(camera);
      label.style.display = "";
      label.style.transform = `translate(-50%, -100%) translate(${((v.current.x + 1) / 2) * size.width}px, ${((1 - v.current.y) / 2) * size.height}px)`;
    }
  });
  return (
    <group ref={ref} visible={false}>
      <mesh geometry={avatarBody} material={body} position={[0, 0.6, 0]} castShadow />
      <mesh geometry={avatarHead} material={accent} position={[0, 1.32, 0]} castShadow />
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
          <RemoteAvatar key={p.userId} userId={p.userId} appearanceKey={p.appearanceKey} />
        ))}
    </group>
  );
}

/** The single per-frame stepper: input → simulation → derived UI state → camera. */
function Stepper() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const labelPos = useRef(new THREE.Vector3());
  const lastTick = useRef(-1);
  const frames = useRef({ count: 0, elapsed: 0 });
  const target = useRef(new THREE.Vector3());
  const { layout: officeV1 } = useScene();

  useFrame((_, delta) => {
    const s = getOfficeState();
    const input = readMoveInput();
    if ((input.forward !== 0 || input.right !== 0) && !s.openStation) {
      const before = avatarState.position;
      const after = step(officeV1, before, input, delta);
      const dx = after.x - before.x;
      const dz = after.z - before.z;
      if (dx !== 0 || dz !== 0) avatarState.heading = Math.atan2(dx, dz);
      avatarState.position = after;
    }
    const room = roomAt(officeV1, avatarState.position);
    const near = nearestStation(officeV1, avatarState.position);
    if (room !== s.currentRoom || near !== s.nearbyStation) setOfficeState({ currentRoom: room, nearbyStation: near });

    // Camera follows the avatar; snaps when reduced motion is on or after "Recentralizar".
    target.current.set(avatarState.position.x, 0, avatarState.position.z);
    const desired = target.current.clone().add(CAMERA_OFFSET);
    const snap = s.reducedMotion || lastTick.current !== s.recenterTick;
    lastTick.current = s.recenterTick;
    if (snap) camera.position.copy(desired);
    else camera.position.lerp(desired, 1 - Math.exp(-6 * Math.min(delta, 0.05)));
    camera.lookAt(camera.position.clone().sub(CAMERA_OFFSET));
    const ortho = camera as THREE.OrthographicCamera;
    if (ortho.zoom !== s.zoom) {
      ortho.zoom = s.zoom;
      ortho.updateProjectionMatrix();
    }

    const label = avatarState.labelEl;
    if (label) {
      labelPos.current.set(avatarState.position.x, 2, avatarState.position.z).project(camera);
      const w = size.width;
      const h = size.height;
      label.style.transform = `translate(-50%, -100%) translate(${((labelPos.current.x + 1) / 2) * w}px, ${((1 - labelPos.current.y) / 2) * h}px)`;
    }

    if (!s.sceneReady) setOfficeState({ sceneReady: true });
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

export default function OfficeScene({ onContextLost, scene = officeScene }: { onContextLost: () => void; scene?: SceneLayout }) {
  const quality = useOffice((s) => s.quality);
  const high = quality === "high";
  return (
    <Canvas
      key={quality}
      orthographic
      shadows={high}
      dpr={high ? [1, 1.5] : 1}
      gl={{ antialias: high, powerPreference: "high-performance" }}
      camera={{ position: [10, 20, 24], zoom: 42, near: 0.1, far: 200 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          onContextLost();
        });
      }}
      aria-hidden="true"
    >
      <color attach="background" args={["#15171b"]} />
      <hemisphereLight args={["#fff6e8", "#3a3f4a", 1.1]} />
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
      <SceneLayoutContext.Provider value={scene}>
      <Floors />
      <Walls />
      <Furniture />
      <Stations />
      <Avatar />
      <RemoteAvatars />
      <Stepper />
      </SceneLayoutContext.Provider>
    </Canvas>
  );
}
