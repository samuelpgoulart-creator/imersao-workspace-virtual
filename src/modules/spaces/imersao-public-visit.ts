import type { Rect, Vec2 } from "@/domain/types";
import publicHq from "./imersao-public-hq.json";

const copy = {
  reception: { name: "Recepção", description: "É por aqui que começa a visita à Sede Empresarial." },
  meeting: { name: "Sala de reunião", description: "Um espaço para apresentar projetos e conversar com parceiros." },
  lounge: { name: "Lounge", description: "Um espaço para encontros e conversas informais." },
};

export type VisitRoom = { key: keyof typeof copy; name: string; description: string; area: Rect; spawn: Vec2 };

// Geometry snapshot of the Sede Empresarial. Private rooms are silhouettes without names or actions.
export const publicVisitRooms: VisitRoom[] = (["reception", "meeting", "lounge"] as const).map((key) => {
  const area = publicHq.areas.find((room) => room.key === key);
  if (!area?.spawn) throw new Error("Área pública ausente na planta");
  return { key, ...copy[key], area: area.area, spawn: area.spawn };
});

export { publicHq };
