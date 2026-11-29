import { z } from "zod";
import type { AvatarConfig } from "@/domain/types";

export const avatarConfigSchema = z.object({
  version: z.literal(1),
  palette: z.enum(["terracota", "oceano", "floresta", "ameixa", "areia", "grafite"]),
  skin: z.enum(["light", "medium", "tan", "deep"]),
  hair: z.enum(["none", "short", "bob", "bun"]),
  hairColor: z.enum(["black", "brown", "blond", "red"]),
  outfit: z.enum(["shirt", "jacket"]),
  accessory: z.enum(["none", "glasses"]),
}).strict();
export const avatarEditSchema = z.object({
  displayName: z.string().trim().min(1, "Informe seu nome.").max(40, "Use até 40 caracteres.").refine((s) => !/[<>\u0000-\u001f]/.test(s), "Use um nome sem marcações ou caracteres de controle."),
  config: avatarConfigSchema,
}).strict();
export function defaultAvatarConfig(palette: string = "terracota"): AvatarConfig {
  const parsed = avatarConfigSchema.shape.palette.safeParse(palette);
  return { version: 1, palette: parsed.success ? parsed.data : "terracota", skin: "medium", hair: "none", hairColor: "brown", outfit: "shirt", accessory: "none" };
}
export function normalizeAvatarConfig(value: unknown, palette: string): AvatarConfig {
  const parsed = avatarConfigSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultAvatarConfig(palette);
}
export function compactAvatarName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] ?? "Pessoa";
  const last = parts.length > 1 ? parts[parts.length - 1] : null;
  return `${first}${last ? ` ${last.charAt(0)}.` : ""}`.slice(0, 24);
}