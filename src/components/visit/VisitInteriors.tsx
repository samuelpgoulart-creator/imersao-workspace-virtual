import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo, type ReactNode } from "react";
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh,
  Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion,
  RepeatWrapping, SRGBColorSpace, SphereGeometry, TextureLoader, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type { Rect } from "@/domain/types";
import type { VisitRoom } from "@/modules/spaces/imersao-public-visit";
import { interiorScale, visitAuditoriumKey } from "@/modules/spaces/imersao-visit-footprint";
import obstacles from "@/modules/spaces/imersao-visit-obstacles.json";

import interiors from "./imersao-visit-interiors.json";

type RoomInterior = {
  accent: string;
  finish: string;
  furniture: Record<string, number[][]>;
  wallDecor: Record<string, number[][]>;
  logo?: number[];
};

const options: Record<string, RoomInterior> = interiors;
const contactFootprints: Record<string, Rect[]> = obstacles;

export function visitInterior(room: VisitRoom) {
  return options[room.name]!;
}

const meshes = {
  box: new BoxGeometry(),
  round: new RoundedBoxGeometry(1, 1, 1, 1, 0.075),
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 14),
  sphere: new SphereGeometry(0.5, 12, 8),
};
type ShapeKey = keyof typeof meshes;

function furnishingGroup(parts: RoomInterior["furniture"]) {
  const group = new Group();
  const groups = new Map<string, Array<{ color: string; transforms: number[][] }>>();

  for (const [surface, transforms] of Object.entries(parts)) {
    const [shape, color, emission, strength, roughness] = surface.split(":");
    const key = [shape, emission, strength, roughness].join(":");
    const entries = groups.get(key) ?? [];
    entries.push({ color: color!, transforms });
    groups.set(key, entries);
  }

  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();

  for (const [key, variants] of groups) {
    const [shape, emission, strength, roughness] = key.split(":");
    const material = new MeshStandardMaterial({
      color: "#ffffff",
      emissive: "#" + emission,
      emissiveIntensity: Number(strength),
      roughness: Number(roughness),
    });
    const count = variants.reduce((total, item) => total + item.transforms.length, 0);
    const instances = new InstancedMesh(meshes[shape as ShapeKey], material, count);
    let index = 0;
    for (const variant of variants) {
      const paint = new Color("#" + variant.color);
      for (const transform of variant.transforms) {
        position.fromArray(transform, 0);
        rotation.fromArray(transform, 3).normalize();
        scale.fromArray(transform, 7);
        instances.setMatrixAt(index, matrix.compose(position, rotation, scale));
        instances.setColorAt(index, paint);
        index += 1;
      }
    }
    instances.computeBoundingSphere();
    group.add(instances);
  }
  return group;
}

function useFurnishing(parts: RoomInterior["furniture"]) {
  const group = useMemo(() => furnishingGroup(parts), [parts]);
  useEffect(() => () => {
    group.traverse((object) => {
      if (!(object instanceof InstancedMesh)) return;
      object.dispose();
      if (object.material instanceof MeshStandardMaterial) object.material.dispose();
    });
  }, [group]);
  return group;
}

export function VisitInterior({ room, showWalls }: { room: VisitRoom; showWalls: boolean }) {
  const variant = visitInterior(room);
  const furniture = useFurnishing(variant.furniture);
  const wallDecor = useFurnishing(variant.wallDecor);
  const { min, max } = room.area;
  return (
    <group position={[(min.x + max.x) / 2, 0, (min.z + max.z) / 2]} rotation-y={room.key === visitAuditoriumKey ? Math.PI : 0} scale={interiorScale}>
      <primitive object={furniture} />
      <group visible={showWalls}>
        <primitive object={wallDecor} />
        {variant.logo && <ReceptionMark transform={variant.logo} />}
      </group>
    </group>
  );
}

function ReceptionMark({ transform }: { transform: number[] }) {
  const mark = useLoader(TextureLoader, "/imersao-virtual-logo.png");
  mark.colorSpace = SRGBColorSpace;
  const [x, y, z, width, height] = transform as [number, number, number, number, number];
  return (
    <mesh position={[x, y, z]} renderOrder={2}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={mark} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function paintTexture(size: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

const floorMaterials = new Map<string, MeshStandardMaterial>();

export function visitFloorMaterial(finish: string) {
  const existing = floorMaterials.get(finish);
  if (existing) return existing;
  const wood = finish === "oak";
  const tile = finish === "tile";
  const texture = paintTexture(256, (context) => {
    const tonal = wood ? ["#be9b78", "#caa984", "#b89370", "#d0ad85"] :
      tile ? ["#d2c7b8", "#d8cebf", "#cfc5b5", "#d6ccb9"] : ["#968c8d", "#9c9291", "#93888b", "#a09491"];
    const rows = wood ? 8 : 4;
    const width = wood ? 128 : 64;
    const height = 256 / rows;
    for (let row = 0; row < rows; row += 1) {
      const offset = wood ? (row % 2) * 64 : 0;
      for (let i = -1; i < 256 / width + 1; i += 1) {
        const x = i * width + offset;
        const y = row * height;
        context.fillStyle = tonal[(i + 4 + row * 3) % tonal.length]!;
        context.fillRect(x, y, width, height);
        context.strokeStyle = wood ? "rgba(92,62,43,.16)" : "rgba(255,255,255,.22)";
        context.strokeRect(x, y, width, height);
      }
    }
    context.fillStyle = wood ? "rgba(84,55,38,.11)" : "rgba(73,58,57,.08)";
    for (let i = 0; i < 750; i += 1) {
      const x = (i * 67.3) % 256;
      const y = (i * 97.7) % 256;
      context.fillRect(x, y, wood ? 5 + i % 15 : 1, 0.55);
    }
  });
  const material = new MeshStandardMaterial({ map: texture, roughness: 0.87 });
  floorMaterials.set(finish, material);
  return material;
}

let shadowMaterial: MeshBasicMaterial | undefined;
const shadowPlane = new PlaneGeometry(1, 1);
shadowPlane.rotateX(-Math.PI / 2);

function createContactShadows(footprints: Rect[]) {
  shadowMaterial ??= new MeshBasicMaterial({
    map: paintTexture(64, (context) => {
      const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 31);
      gradient.addColorStop(0, "rgba(27,18,19,.47)");
      gradient.addColorStop(0.54, "rgba(27,18,19,.27)");
      gradient.addColorStop(1, "rgba(27,18,19,0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 64, 64);
    }),
    transparent: true,
    depthWrite: false,
  });
  const shade = new InstancedMesh(shadowPlane, shadowMaterial, footprints.length);
  const matrix = new Matrix4();
  const position = new Vector3();
  const scale = new Vector3();
  const rotation = new Quaternion();
  footprints.forEach(({ min, max }, index) => {
    position.set((min.x + max.x) / 2 + 0.07, 0.023, (min.z + max.z) / 2 + 0.10);
    scale.set(max.x - min.x + 0.82, 1, max.z - min.z + 0.78);
    shade.setMatrixAt(index, matrix.compose(position, rotation, scale));
  });
  shade.computeBoundingSphere();
  return shade;
}

export function ContactShadows({ footprints }: { footprints: Rect[] }): ReactNode {
  const shadows = useMemo(() => createContactShadows(footprints), [footprints]);
  useEffect(() => () => shadows.dispose(), [shadows]);
  return <primitive object={shadows} />;
}

export function FloorContact({ room }: { room: VisitRoom }): ReactNode {
  return <ContactShadows footprints={contactFootprints[room.name]!} />;
}
