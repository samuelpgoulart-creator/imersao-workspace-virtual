import { describe, expect, it } from "vitest";
import { avatarConfigSchema, avatarEditSchema, compactAvatarName, defaultAvatarConfig, normalizeAvatarConfig } from "@/modules/identity/avatar";
import { appearancePresets, resolveAppearance } from "@/components/office/appearances";

describe("P2 own avatar", () => {
  it("preserves all six legacy palettes exactly", () => {
    expect(appearancePresets).toHaveLength(6);
    for (const p of appearancePresets) expect(resolveAppearance(p.key, null)).toEqual(p.appearance);
  });
  it("allows only catalogue skin, hair, colors, clothing and accessories", () => {
    const base = defaultAvatarConfig();
    for (const skin of ["light", "medium", "tan", "deep"]) expect(avatarConfigSchema.safeParse({ ...base, skin }).success).toBe(true);
    for (const key of ["skin", "hair", "hairColor", "outfit", "accessory", "palette"]) expect(avatarConfigSchema.safeParse({ ...base, [key]: "external-model" }).success).toBe(false);
    expect(avatarConfigSchema.safeParse({ ...base, role: "admin" }).success).toBe(false);
  });
  it("rejects edited ownership and markup, empty or overlong names", () => {
    const config = defaultAvatarConfig();
    expect(avatarEditSchema.safeParse({ displayName: "Samuel", config, userId: "someone-else" }).success).toBe(false);
    for (const displayName of ["", " ", "a".repeat(41), "<script>", "a\nb"]) expect(avatarEditSchema.safeParse({ displayName, config }).success).toBe(false);
    expect(avatarEditSchema.parse({ displayName: " Samuel ", config }).displayName).toBe("Samuel");
  });
  it("normalizes unknown or old values compatibly", () => {
    expect(normalizeAvatarConfig(null, "oceano")).toEqual(defaultAvatarConfig("oceano"));
    expect(normalizeAvatarConfig({ version: 99 }, "invalid")).toEqual(defaultAvatarConfig());
  });
  it("renders saved choices with the selected legacy colors", () => {
    const config = { ...defaultAvatarConfig("floresta"), hair: "bun" as const, accessory: "glasses" as const };
    const appearance = resolveAppearance("terracota", config);
    expect(appearance.config).toEqual(config);
    expect(appearance.bodyColor).toBe("#4f8a5b");
  });
  it("keeps compact names at most 24 characters", () => {
    expect(compactAvatarName("SAMUEL PEREIRA GOULART")).toBe("SAMUEL G.");
    expect(compactAvatarName("a".repeat(40))).toHaveLength(24);
  });
});