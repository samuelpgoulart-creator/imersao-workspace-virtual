import { Canvas } from "@react-three/fiber";
import type { AvatarAppearance } from "@/domain/types";
import { AvatarFigure } from "./AvatarFigure";

/** Editor preview: same AvatarFigure as the office, three-quarter view. */
export default function AvatarPreview3D({ appearance }: { appearance: AvatarAppearance }) {
  return <Canvas className="!h-44 !w-40" dpr={[1, 1.5]} frameloop="demand" camera={{ position: [1.5, 1.55, 2.6], fov: 32 }}
    onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)} data-testid="avatar-preview-3d">
    <ambientLight intensity={0.75} />
    <directionalLight position={[3, 5, 4]} intensity={1.3} />
    <group rotation={[0, 0.5, 0]}><AvatarFigure appearance={appearance} /></group>
  </Canvas>;
}
