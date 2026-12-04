/**
 * 3D scene materials, intentionally separate from UI tokens (src/styles.css).
 * Scene colors may be content-useful (zones, floors, furniture) and are not bound to the brand palette.
 * Used from Etapa 1 onward.
 */
export const sceneMaterials = {
  floor: "#2a2a2e",
  wallLow: "#d9d6cf",
  furnitureWood: "#b58a5c",
  furnitureFabric: "#5b6b7a",
  plant: "#4f8a5b",
  platform: "#5f8f86",
  agentStation: "#9aa0a8",
  infoStation: "#e0c48a",
  monitor: "#1c1f24",
  highlight: "#f5f1e6",
  avatarDefault: "#888888",
  avatarAccent: "#ffffff",
  background: "#15171b",
  skyLight: "#fff6e8",
  groundLight: "#3a3f4a",
  labelBackground: "#20272b",
  labelText: "#ffffff",
  floorGrid: "#ffffff",
  avatarSkin: { light: "#f2d3b3", medium: "#c99572", tan: "#986346", deep: "#593c30" },
  avatarHair: { black: "#202024", brown: "#69432e", blond: "#d5b770", red: "#a94e37" },
  glasses: "#252730",
  zones: {
    reception: "#c9b79c",
    operations: "#8fa3b8",
    meeting: "#a99cc4",
    xr_lab: "#7fb3a8",
    lounge: "#d1a48c",
    classroom: "#b9aa8c",
    group_tables: "#9cb39a",
    lab: "#8eaec4",
  },
} as const;

export const visitMaterials = {
  plaster: "#eae3d9",
  corridor: "#514d54",
  sky: "#fff4de",
  bounce: "#8f817c",
  sun: "#fff2dd",
  fill: "#dae5fa",
  wood: "#b27a4e",
  walnut: "#674a3d",
  fabric: "#b5674e",
  chair: "#496f75",
};
