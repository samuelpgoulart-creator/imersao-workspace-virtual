import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { Group } from "three";

import { AvatarFigure } from "@/components/office/AvatarFigure";
import { publicVisitLayout, visitKeys, type VisitWalk } from "@/modules/spaces/imersao-public-visit";
import { MAX_STEP_DT, roomAt, step } from "@/modules/spaces/navigation";
import { sceneMaterials } from "@/scene/tokens";

const appearance = { bodyColor: sceneMaterials.highlight, accentColor: sceneMaterials.monitor };

export function VisitAvatar({ walk }: { walk: VisitWalk }) {
  const figure = useRef<Group>(null);
  const { invalidate } = useThree();
  const lastRoom = useRef(roomAt(publicVisitLayout, walk.position));

  useLayoutEffect(() => {
    walk.requestFrame = invalidate;
    return () => { walk.requestFrame = () => {}; };
  }, [invalidate, walk]);

  useFrame(({ camera }, dt) => {
    const held = new Set(walk.touch.values());
    for (const key of walk.keyboard) {
      const direction = visitKeys.get(key);
      if (direction) held.add(direction);
    }
    if (walk.nudge) held.add(walk.nudge);
    if (held.size) {
      const previous = walk.position;
      walk.position = step(publicVisitLayout, previous, {
        forward: Number(held.has("up")) - Number(held.has("down")),
        right: Number(held.has("right")) - Number(held.has("left")),
      }, walk.nudge ? MAX_STEP_DT : dt);
      delete walk.nudge;
      const dx = walk.position.x - previous.x;
      const dz = walk.position.z - previous.z;
      if (dx !== 0 || dz !== 0) walk.direction = Math.atan2(dx, dz);
      if (walk.keyboard.size || walk.touch.size) invalidate();
    }

    const { x, z } = walk.position;
    figure.current?.position.set(x, 0, z);
    if (figure.current) figure.current.rotation.y = walk.direction;
    camera.position.set(x + 70, 76, z + 70);
    camera.lookAt(x, 0, z);
    const room = roomAt(publicVisitLayout, walk.position);
    if (lastRoom.current !== room) {
      lastRoom.current = room;
      walk.onAreaChange(room);
    }
  });

  return (
    <group ref={figure} position={[walk.position.x, 0, walk.position.z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.035}>
        <ringGeometry args={[0.55, 0.71, 32]} />
        <meshBasicMaterial color={sceneMaterials.highlight} />
      </mesh>
      <AvatarFigure appearance={appearance} />
    </group>
  );
}
