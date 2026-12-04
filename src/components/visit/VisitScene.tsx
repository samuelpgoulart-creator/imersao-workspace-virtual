import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect } from "react";
import type { OrthographicCamera } from "three";

import { publicVisitBounds, type VisitWalk } from "@/modules/spaces/imersao-public-visit";
import { sceneMaterials } from "@/scene/tokens";

import { VisitAvatar } from "./VisitAvatar";
import { HqArchitecture, InteriorLights } from "./HqArchitecture";

type VisitSceneProps = {
  activeRoom?: string | null;
  walk?: VisitWalk;
  onContextLost: () => void;
};

const centerZ = (publicVisitBounds.min.z + publicVisitBounds.max.z) / 2;
function FitView({ onContextLost, walking }: { onContextLost: () => void; walking: boolean }) {
  const { camera, size, gl, invalidate } = useThree();
  useLayoutEffect(() => {
    const orthographic = camera as OrthographicCamera;
    orthographic.zoom = walking ? Math.min(size.width / 28, size.height / 27) : Math.min(size.width / 106, size.height / 72);
    orthographic.updateProjectionMatrix();
    invalidate();
  }, [camera, invalidate, size.height, size.width, walking]);

  useEffect(() => {
    const lost = (event: Event) => { event.preventDefault(); onContextLost(); };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => gl.domElement.removeEventListener("webglcontextlost", lost);
  }, [gl, onContextLost]);
  return null;
}

export default function VisitScene({ activeRoom, onContextLost, walk }: VisitSceneProps) {
  return (
    <Canvas
      orthographic
      aria-hidden="true"
      frameloop="demand"
      dpr={[1, 1.35]}
      camera={{ position: [70, 76, centerZ + 70], zoom: 5, near: 0.1, far: 320 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={[sceneMaterials.background]} />
      <InteriorLights />
      <FitView onContextLost={onContextLost} walking={Boolean(walk)} />
      {!walk && <OrbitControls target={[0, 0, centerZ]} enablePan={false} enableDamping={false} minPolarAngle={0.32} maxPolarAngle={1.15} minZoom={2} maxZoom={18} />}
      <HqArchitecture activeRoom={activeRoom ?? null} overview={!walk} />
      {walk && <VisitAvatar walk={walk} />}
    </Canvas>
  );
}
