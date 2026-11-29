import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { SceneLayout } from "@/modules/spaces/scene-layout";
import { sceneMaterials } from "@/scene/tokens";
import { avatarState } from "./avatar-state";
import { getOfficeState } from "./store";

function Nameplate({ text, x, z, small = false }: { text: string; x: number; z: number; small?: boolean }) {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(() => {
    if (ref.current && small) ref.current.visible = !getOfficeState().overview && Math.hypot(x - avatarState.position.x, z - avatarState.position.z) < 14;
  });
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = small ? 128 : 768;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = sceneMaterials.labelBackground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = sceneMaterials.labelText;
    ctx.font = `600 ${small ? 48 : 38}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, 48, canvas.width - 24);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    setTexture(map);
    return () => map.dispose();
  }, [text, small]);
  if (!texture) return null;
  return <sprite ref={ref} position={[x, small ? 1.5 : 1.8, z]} scale={small ? [0.8, 0.6, 1] : [8, 1, 1]}>
    <spriteMaterial map={texture} toneMapped={false} depthTest={false} />
  </sprite>;
}

export function SceneLabels({ scene }: { scene: SceneLayout }) {
  return <group>
    {scene.layout.rooms.map((r) => <Nameplate key={r.key} text={r.name} x={(r.area.min.x + r.area.max.x) / 2} z={r.area.min.z + 0.7} />)}
    {scene.desks?.map((d) => <Nameplate key={d.key} text={String(d.number).padStart(2, "0")} x={d.position.x} z={d.position.z} small />)}
  </group>;
}