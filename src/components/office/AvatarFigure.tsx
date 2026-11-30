import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { AvatarAppearance } from "@/domain/types";
import { sceneMaterials } from "@/scene/tokens";

/**
 * Low-poly adult figure (~1.7 world units). Shared geometries; only materials vary per avatar.
 * Same component is used in the office scene and in the editor preview.
 */
const seg = 8;
const torso = new THREE.CapsuleGeometry(0.2, 0.32, 3, seg);
const hips = new THREE.CapsuleGeometry(0.18, 0.06, 3, seg);
const limb = new THREE.CapsuleGeometry(0.065, 0.36, 2, 6);
const leg = new THREE.CapsuleGeometry(0.08, 0.4, 2, 6);
const hand = new THREE.SphereGeometry(0.06, 6, 4);
const shoe = new THREE.BoxGeometry(0.13, 0.08, 0.24);
const neck = new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6);
const head = new THREE.SphereGeometry(0.19, 12, 9);
const eye = new THREE.SphereGeometry(0.022, 6, 4);
const nose = new THREE.ConeGeometry(0.025, 0.06, 5);
const hairCap = new THREE.SphereGeometry(0.205, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);
const hairBack = new THREE.SphereGeometry(0.2, 10, 7, Math.PI * 0.15, Math.PI * 0.7);
const box = new THREE.BoxGeometry(1, 1, 1);
const ring = new THREE.TorusGeometry(0.045, 0.009, 4, 10);

const pants = "#2b2f3a";
const shoes = "#1c1c1c";

export function AvatarFigure({ appearance }: { appearance: AvatarAppearance }) {
  const c = appearance.config;
  const colors = [appearance.bodyColor, c ? sceneMaterials.avatarSkin[c.skin] : "#e0b48f", c ? sceneMaterials.avatarHair[c.hairColor] : sceneMaterials.avatarHair.brown, appearance.accentColor, sceneMaterials.glasses, pants, shoes];
  const materials = useMemo(() => colors.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 })), [colors.join("|")]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  const [cloth, skin, hair, accent, dark, pant, shoe_] = materials;
  if (!cloth || !skin || !hair || !accent || !dark || !pant || !shoe_) return null;
  const jacket = c?.outfit === "jacket";
  const sleeve = jacket ? accent : cloth;
  const hairStyle = c ? c.hair : "short";
  return <group dispose={null}>
    {/* legs + shoes */}
    {[-0.1, 0.1].map((x) => <group key={x}>
      <mesh geometry={leg} material={pant} position={[x, 0.36, 0]} castShadow />
      <mesh geometry={shoe} material={shoe_} position={[x, 0.04, 0.04]} castShadow />
    </group>)}
    <mesh geometry={hips} material={pant} position={[0, 0.66, 0]} scale={[1, 1, 0.8]} />
    {/* torso */}
    <mesh geometry={torso} material={cloth} position={[0, 0.98, 0]} scale={[1.05, 1, 0.72]} castShadow />
    {jacket && <>
      <mesh geometry={torso} material={accent} position={[-0.11, 0.98, 0.01]} scale={[0.5, 1.02, 0.76]} />
      <mesh geometry={torso} material={accent} position={[0.11, 0.98, 0.01]} scale={[0.5, 1.02, 0.76]} />
    </>}
    {!jacket && <mesh geometry={box} material={accent} position={[0, 1.2, 0.13]} scale={[0.14, 0.04, 0.02]} />}
    {/* arms slightly away from body, relaxed elbows */}
    {[-1, 1].map((s) => <group key={s} position={[s * 0.27, 1.14, 0]} rotation={[0.05, 0, s * 0.12]}>
      <mesh geometry={limb} material={sleeve} position={[0, -0.22, 0]} castShadow />
      <mesh geometry={hand} material={skin} position={[0, -0.48, 0.01]} />
    </group>)}
    {/* head */}
    <mesh geometry={neck} material={skin} position={[0, 1.27, 0]} />
    <group position={[0, 1.47, 0]}>
      <mesh geometry={head} material={skin} scale={[1, 1.1, 0.98]} castShadow />
      {[-0.07, 0.07].map((x) => <mesh key={x} geometry={eye} material={dark} position={[x, 0.02, 0.172]} />)}
      <mesh geometry={nose} material={skin} position={[0, -0.03, 0.19]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={box} material={dark} position={[0, -0.095, 0.17]} scale={[0.06, 0.012, 0.01]} />
      {hairStyle !== "none" && <mesh geometry={hairCap} material={hair} position={[0, 0.03, -0.01]} scale={[1.03, 1.08, 1.05]} />}
      {hairStyle === "bob" && <mesh geometry={hairBack} material={hair} position={[0, -0.06, -0.02]} rotation={[0, Math.PI, 0]} scale={[1.12, 1.15, 1.12]} />}
      {hairStyle === "bun" && <mesh geometry={head} material={hair} position={[0, 0.17, -0.13]} scale={0.42} />}
      {c?.accessory === "glasses" && <group position={[0, 0.02, 0.19]}>
        {[-0.07, 0.07].map((x) => <mesh key={x} geometry={ring} material={dark} position={[x, 0, 0]} />)}
        <mesh geometry={box} material={dark} scale={[0.05, 0.01, 0.01]} />
      </group>}
    </group>
  </group>;
}
