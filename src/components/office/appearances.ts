import type { AvatarAppearance } from "@/domain/types";
import { avatarConfigSchema, normalizeAvatarConfig } from "@/modules/identity/avatar";

/** Avatar appearance presets: scene colors (not UI brand tokens), each with a text label. */
export const appearancePresets: readonly { key: string; label: string; appearance: AvatarAppearance }[] = [
  { key: "terracota", label: "Terracota", appearance: { bodyColor: "#c8664a", accentColor: "#f2d3b3" } },
  { key: "oceano", label: "Oceano", appearance: { bodyColor: "#3f78a8", accentColor: "#d6e6f2" } },
  { key: "floresta", label: "Floresta", appearance: { bodyColor: "#4f8a5b", accentColor: "#e3efd9" } },
  { key: "ameixa", label: "Ameixa", appearance: { bodyColor: "#7d5a9c", accentColor: "#eadcf4" } },
  { key: "areia", label: "Areia", appearance: { bodyColor: "#c9a66b", accentColor: "#3b3226" } },
  { key: "grafite", label: "Grafite", appearance: { bodyColor: "#4a4d55", accentColor: "#f0c04a" } },
];

export const defaultAppearanceKey = "terracota";

export function resolveAppearance(key: string, raw?: unknown): AvatarAppearance {
  const preset = appearancePresets.find((p) => p.key === key) ?? appearancePresets[0];
  const config = normalizeAvatarConfig(raw, key);
  const chosen = appearancePresets.find((p) => p.key === config.palette) ?? preset;
  const base = chosen?.appearance ?? { bodyColor: "#c8664a", accentColor: "#f2d3b3" };
  // Old records retain their exact two-color silhouette until explicitly saved.
  return avatarConfigSchema.safeParse(raw).success ? { ...base, config } : { ...(preset?.appearance ?? base) };
}
