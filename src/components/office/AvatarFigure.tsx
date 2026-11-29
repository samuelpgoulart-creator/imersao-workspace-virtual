import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { AvatarAppearance } from "@/domain/types";
import { sceneMaterials } from "@/scene/tokens";

const body = new THREE.CapsuleGeometry(0.3, 0.6, 4, 8);
const head = new THREE.SphereGeometry(0.22, 12, 8);
const box = new THREE.BoxGeometry(1, 1, 1);
const hairCap = new THREE.SphereGeometry(0.235, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6);

export function AvatarFigure({ appearance }: { appearance: AvatarAppearance }) {
  const c = appearance.config;
  const colors = [appearance.bodyColor, c ? sceneMaterials.avatarSkin[c.skin] : appearance.accentColor, c ? sceneMaterials.avatarHair[c.hairColor] : sceneMaterials.avatarHair.brown, appearance.accentColor, sceneMaterials.glasses];
  const materials = useMemo(() => colors.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true })), [colors.join("|")]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  const [cloth, skin, hair, accent, glasses] = materials;
  if (!cloth || !skin || !hair || !accent || !glasses) return null;
  return <group dispose={null}>
    <mesh geometry={body} material={cloth} position={[0, 0.6, 0]} castShadow />
    <mesh geometry={head} material={skin} position={[0, 1.32, 0]} castShadow />
    <mesh geometry={box} material={accent} position={[0, 0.75, 0.28]} scale={c?.outfit === "jacket" ? [0.11, 0.65, 0.05] : [0.18, 0.12, 0.08]} />
    {c && c.hair !== "none" && <mesh geometry={hairCap} material={hair} position={[0, 1.34, 0]} />}
    {c?.hair === "bob" && <mesh geometry={box} material={hair} position={[0, 1.25, -0.14]} scale={[0.46, 0.4, 0.25]} />}
    {c?.hair === "bun" && <mesh geometry={head} material={hair} position={[0, 1.56, -0.14]} scale={[0.6, 0.6, 0.6]} />}
    {c?.accessory === "glasses" && <group position={[0, 1.34, 0.19]}>
      {[-0.105, 0.105].map((x) => <mesh key={x} geometry={box} material={glasses} position={[x, 0, 0]} scale={[0.17, 0.1, 0.035]} />)}
      <mesh geometry={box} material={glasses} scale={[0.09, 0.025, 0.035]} />
    </group>}
  </group>;
}