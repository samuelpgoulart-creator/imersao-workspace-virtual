import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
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
import { SceneLabels } from "./SceneLabels";
import { officeDebug } from "./debug";

const SceneLayoutContext = createContext<SceneLayout>(officeScene);
const useScene = () => useContext(SceneLayoutContext);

const CAMERA_OFFSET = new THREE.Vector3(70, 70, 70);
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

/** Reuse one geometry and draw call for repeated furniture/walls. */
function Blocks({ items, material }: { items: readonly { rect: Rect; height: number; y?: number }[]; material: THREE.Material }) {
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
  return <instancedMesh ref={ref} args={[unitBox, material, items.length]} castShadow receiveShadow dispose={null} />;
}

function useFloorMaterial(color: string) {
  const material = useMaterial(color);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 64, 64);
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = sceneMaterials.floorGrid;
    ctx.strokeRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);
    material.map = texture;
    material.needsUpdate = true;
    return () => { material.map = null; texture.dispose(); };
  }, [material, color]);
  return material;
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
    reception: useFloorMaterial(sceneMaterials.zones.reception),
    operations: useFloorMaterial(sceneMaterials.zones.operations),
    meeting: useFloorMaterial(sceneMaterials.zones.meeting),
    xr_lab: useFloorMaterial(sceneMaterials.zones.xr_lab),
    lounge: useFloorMaterial(sceneMaterials.zones.lounge),
    classroom: useFloorMaterial(sceneMaterials.zones.classroom),
    group_tables: useFloorMaterial(sceneMaterials.zones.group_tables),
    lab: useFloorMaterial(sceneMaterials.zones.lab),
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
      <Blocks items={[...officeWalls, ...perimeter].map((rect) => ({ rect, height: WALL_HEIGHT }))} material={wall} />
    </group>
  );
}

function Furniture() {
  const wood = useMaterial(sceneMaterials.furnitureWood);
  const fabric = useMaterial(sceneMaterials.furnitureFabric);
  const platform = useMaterial(sceneMaterials.platform);
  const monitor = useMaterial(sceneMaterials.monitor);
  const plant = useMaterial(sceneMaterials.plant);
  const { furniture: officeFurniture, plants, desks, seats } = useScene();
  const deskTops = officeFurniture.filter((f) => f.kind === "desk" || f.kind === "table").map((f) => ({ rect: f.rect, height: 0.12, y: f.height - 0.12 }));
  const legs = officeFurniture.filter((f) => f.kind === "desk" || f.kind === "table").flatMap((f) => [f.rect.min.x + 0.15, f.rect.max.x - 0.3].map((x) => ({ rect: { min: { x, z: f.rect.min.z + 0.15 }, max: { x: x + 0.15, z: f.rect.max.z - 0.15 } }, height: f.height - 0.12 })));
  const chairs = [...(desks?.map((d) => ({ x: d.position.x, z: d.position.z + 0.85 })) ?? []), ...(seats ?? [])];
  return (
    <group>
      <Blocks items={[...deskTops, ...legs, ...officeFurniture.filter((f) => f.kind === "bench")]} material={wood} />
      <Blocks items={officeFurniture.filter((f) => f.kind === "sofa")} material={fabric} />
      <Blocks items={officeFurniture.filter((f) => f.kind === "platform")} material={platform} />
      <Blocks items={chairs.map((p) => ({ rect: { min: { x: p.x - 0.3, z: p.z - 0.3 }, max: { x: p.x + 0.3, z: p.z + 0.3 } }, height: 0.45 }))} material={fabric} />
      <Blocks items={chairs.map((p) => ({ rect: { min: { x: p.x - 0.3, z: p.z + 0.2 }, max: { x: p.x + 0.3, z: p.z + 0.3 } }, height: 0.45, y: 0.45 }))} material={fabric} />
      <Blocks items={desks?.map((d) => ({ rect: { min: { x: d.position.x - 0.3, z: d.position.z - 0.2 }, max: { x: d.position.x + 0.3, z: d.position.z - 0.12 } }, height: 0.45, y: 0.75 })) ?? []} material={monitor} />
      {plants.map(([x, z], i) => (
        <mesh key={i} geometry={pedestal} material={plant} position={[x ?? 0, 0.45, z ?? 0]} scale={[1, 1.4, 1]} castShadow />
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
  const profile = useOffice((s) => s.profile);
  const body = useMaterial(profile?.appearance.bodyColor ?? sceneMaterials.avatarDefault);
  const accent = useMaterial(profile?.appearance.accentColor ?? sceneMaterials.avatarAccent);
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
  const preset = appearancePresets.find((p) => p.key === appearanceKey) ?? appearancePresets[0];
  const body = useMaterial(preset?.appearance.bodyColor ?? sceneMaterials.avatarDefault);
  const accent = useMaterial(preset?.appearance.accentColor ?? sceneMaterials.avatarAccent);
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
      const px = Math.max(label.offsetWidth / 2 + 4, Math.min(size.width - label.offsetWidth / 2 - 4, ((v.current.x + 1) / 2) * size.width));
      label.style.transform = `translate(-50%, -100%) translate(${px}px, ${((1 - v.current.y) / 2) * size.height}px)`;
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
  const gl = useThree((s) => s.gl);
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
      if (s.overview && (dx !== 0 || dz !== 0)) setOfficeState({ overview: false });
    }
    const room = roomAt(officeV1, avatarState.position);
    const near = nearestStation(officeV1, avatarState.position);
    if (room !== s.currentRoom || near !== s.nearbyStation) setOfficeState({ currentRoom: room, nearbyStation: near });

    // Camera follows the avatar; snaps when reduced motion is on or after "Recentralizar".
    const overview = getOfficeState().overview && officeV1.mode === "work";
    const b = officeV1.bounds;
    target.current.set(overview ? (b.min.x + b.max.x) / 2 : avatarState.position.x, 0, overview ? (b.min.z + b.max.z) / 2 : avatarState.position.z);
    const desired = target.current.clone().add(CAMERA_OFFSET);
    const snap = s.reducedMotion || lastTick.current !== s.recenterTick;
    lastTick.current = s.recenterTick;
    if (snap) camera.position.copy(desired);
    else camera.position.lerp(desired, 1 - Math.exp(-6 * Math.min(delta, 0.05)));
    camera.lookAt(camera.position.clone().sub(CAMERA_OFFSET));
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
      labelPos.current.set(avatarState.position.x, 2, avatarState.position.z).project(camera);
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
  return (
    <Canvas
      key={quality}
      frameloop={paused ? "never" : "always"}
      orthographic
      shadows={high}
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
      <hemisphereLight args={[sceneMaterials.skyLight, sceneMaterials.groundLight, 1.1]} />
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
      <SceneLayoutContext.Provider value={scene}>
      <Floors />
      <Walls />
      <Furniture />
      <Stations />
      {scene.label && <SceneLabels scene={scene} />}
      <Avatar />
      <RemoteAvatars />
      <Stepper />
      </SceneLayoutContext.Provider>
    </Canvas>
  );
}
