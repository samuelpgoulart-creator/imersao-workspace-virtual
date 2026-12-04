/**
 * Minimal domain contracts (Etapa 0). Pure data shapes: no UI state, no provider SDKs.
 * Authorization never derives from these client-side values; it is enforced by the backend.
 */

export type Uuid = string;
/** ISO-8601 timestamp in UTC. Display conversion happens in src/lib/time.ts. */
export type UtcIsoString = string;

export type WorkspaceMode = "work" | "teaching";
export type OrganizationRole = "owner" | "admin" | "member" | "guest";
export type CohortRole = "instructor" | "student";
export type SessionRole = "moderator";

export interface Workspace {
  id: Uuid;
  name: string;
  slug: string;
  enabledModes: readonly WorkspaceMode[];
  /** IANA time zone, e.g. "America/Sao_Paulo". Never a fixed UTC offset. */
  timeZone: string;
  createdAt: UtcIsoString;
}

export interface Vec2 {
  x: number;
  z: number;
}

/** Axis-aligned rectangle on the floor plane (world units). */
export interface Rect {
  min: Vec2;
  max: Vec2;
}

export type RoomKind =
  | "reception"
  | "operations"
  | "meeting"
  | "xr_lab"
  | "lounge"
  | "classroom"
  | "group_tables"
  | "lab";

/** A room has a persistent identity; its visual area does NOT grant access. */
export interface Room {
  id: Uuid;
  workspaceId: Uuid;
  spaceId: Uuid;
  key: string;
  name: string;
  kind: RoomKind;
  area: Rect;
  /** Safe arrival point used by direct-mode navigation (must be free of obstacles). */
  spawn: Vec2;
}

export type WorkstationKind = "agent" | "content" | "project" | "info";

export interface Workstation {
  id: Uuid;
  workspaceId: Uuid;
  roomId: Uuid;
  key: string;
  label: string;
  kind: WorkstationKind;
  position: Vec2;
  /** Optional authorized resource reference; pointing at it never grants access by itself. */
  resourceRef?: { type: "project" | "document" | "agent"; id: Uuid };
}

/** Versioned, data-driven layout. Permissions are deliberately kept out of this JSON. */
export interface LayoutTemplate {
  schemaVersion: 1;
  templateKey: string;
  mode: WorkspaceMode;
  bounds: Rect;
  entryPoints: readonly Vec2[];
  /** Visual arrivals after an already authorized call connection. */
  callArrivals?: Readonly<Record<string, Vec2>>;
  rooms: readonly Omit<Room, "id" | "workspaceId" | "spaceId">[];
  obstacles: readonly Rect[];
  workstations: readonly Omit<Workstation, "id" | "workspaceId" | "roomId">[];
}

export interface Space {
  id: Uuid;
  workspaceId: Uuid;
  name: string;
  mode: WorkspaceMode;
  layout: LayoutTemplate;
  createdAt: UtcIsoString;
}

export type PresenceStatus = "available" | "focused" | "away";

export interface AvatarAppearance {
  bodyColor: string;
  accentColor: string;
  config?: AvatarConfig;
}

export interface AvatarConfig {
  version: 1;
  palette: "terracota" | "oceano" | "floresta" | "ameixa" | "areia" | "grafite";
  skin: "light" | "medium" | "tan" | "deep";
  hair: "none" | "short" | "bob" | "bun";
  hairColor: "black" | "brown" | "blond" | "red";
  outfit: "shirt" | "jacket";
  accessory: "none" | "glasses";
}

interface ParticipantBase {
  id: Uuid;
  workspaceId: Uuid;
  displayName: string;
}

export interface HumanParticipant extends ParticipantBase {
  kind: "human";
  userId: Uuid;
  status: PresenceStatus;
  appearance: AvatarAppearance;
}

export type AgentConnectionState = "not_connected" | "idle" | "running" | "awaiting_approval" | "error";

/** Agents are always labelled as AI and use their own service credentials. */
export interface AgentParticipant extends ParticipantBase {
  kind: "agent";
  isAi: true;
  agentDefinitionId: Uuid;
  connection: AgentConnectionState;
}

export type Participant = HumanParticipant | AgentParticipant;
