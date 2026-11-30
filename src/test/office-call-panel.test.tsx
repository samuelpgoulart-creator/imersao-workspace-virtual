import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({token: vi.fn(), check: vi.fn(), release: vi.fn(), instances: [] as any[], connect: vi.fn(), arrival: vi.fn()}));
vi.mock("@tanstack/react-query", () => ({useQuery: () => ({isPending: false, data: {configured: true}})}));
vi.mock("@tanstack/react-start", () => ({useServerFn: (fn: unknown) => fn}));
vi.mock("@/lib/calls.functions", () => ({getCallSetupStatus: vi.fn(), requestCallToken: mocks.token, checkOfficeCallAccess: mocks.check, releaseOfficeCall: mocks.release}));
vi.mock("@/lib/teaching.functions", () => ({requestLessonCallToken: vi.fn()}));
vi.mock("livekit-client", () => ({
  isBrowserSupported: () => true,
  DisconnectReason: {PARTICIPANT_REMOVED: 4}, Track: {Source: {ScreenShare: "screen_share"}},
  RoomEvent: Object.fromEntries(["ParticipantConnected", "ParticipantDisconnected", "TrackSubscribed", "TrackUnsubscribed", "TrackMuted", "TrackUnmuted", "LocalTrackPublished", "LocalTrackUnpublished", "ActiveSpeakersChanged", "Reconnecting", "Reconnected", "MediaDevicesError", "Disconnected"].map((x) => [x, x])),
  Room: class {
    static getLocalDevices = vi.fn(async () => []);
    state = "connected";
    remoteParticipants = new Map(); handlers = new Map();
    localParticipant = {identity: "me", name: "Samuel", isMicrophoneEnabled: false, isCameraEnabled: false, trackPublications: new Map(), setMicrophoneEnabled: vi.fn(), setCameraEnabled: vi.fn(), setScreenShareEnabled: vi.fn()};
    disconnect = vi.fn(async () => { this.handlers.get("Disconnected")?.(0); });
    connect = mocks.connect;
    on(event: string, fn: unknown) {this.handlers.set(event, fn); return this;}
    constructor() {mocks.instances.push(this);}
  },
}));
import { CallPanel } from "@/components/office/CallPanel";
const rooms = [{key: "meeting", name: "Reunião"}, {key: "samuel", name: "Sala de Samuel"}];
function panel(defaultRoomKey = "meeting") {return <CallPanel workspaceId="workspace" role="owner" defaultRoomKey={defaultRoomKey} roomOptions={rooms} onConnected={mocks.arrival} />;}
async function prepare() {await waitFor(() => expect(screen.getByRole("button", {name: "Preparar chamada"})).toBeEnabled()); fireEvent.click(screen.getByRole("button", {name: "Preparar chamada"})); await screen.findByRole("button", {name: "Entrar na chamada"});}
async function join() {await prepare(); fireEvent.click(screen.getByRole("button", {name: "Entrar na chamada"})); await screen.findByText(/Em chamada/);}
beforeEach(() => {
  vi.clearAllMocks(); mocks.instances.length = 0;
  mocks.token.mockResolvedValue({ok: true, token: "test-token", url: "wss://test.invalid", role: "owner"});
  mocks.check.mockResolvedValue({ok: true, role: "owner"}); mocks.release.mockResolvedValue({ok: true}); mocks.connect.mockResolvedValue(undefined); mocks.arrival.mockReturnValue(true);
});
afterEach(cleanup);
describe("office call lifecycle", () => {
  it("requires a valid selection outside call rooms and never teleports during selection/preview", async () => {
    render(panel("reception"));
    expect(screen.getByRole("combobox")).toHaveValue("");
    expect(screen.getByRole("button", {name: "Preparar chamada"})).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox"), {target: {value: "samuel"}}); await prepare();
    expect(screen.getByRole("region", {name: "Chamada ampliada"})).toBeVisible();
    expect(mocks.arrival).not.toHaveBeenCalled(); expect(mocks.token).not.toHaveBeenCalled();
    expect(screen.getByRole("button", {name: "Microfone ao entrar: desligado"})).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", {name: "Câmera: desligada"})).toHaveAttribute("aria-pressed", "false");
  });
  it("arrives only after media connection; expanding/minimizing preserves one room, token and devices", async () => {
    let resolve!: () => void; mocks.connect.mockReturnValue(new Promise<void>((r) => {resolve = r;}));
    render(panel()); await prepare(); fireEvent.click(screen.getByRole("button", {name: "Entrar na chamada"}));
    await waitFor(() => expect(mocks.connect).toHaveBeenCalled()); expect(mocks.arrival).not.toHaveBeenCalled();
    await act(async () => resolve()); await screen.findByText(/Em chamada/); expect(mocks.arrival).toHaveBeenCalledWith("meeting");
    const room = mocks.instances[0];
    fireEvent.click(screen.getByRole("button", {name: "Voltar ao escritório"}));
    fireEvent.click(screen.getByRole("button", {name: "Ampliar chamada"}));
    fireEvent.keyDown(screen.getByRole("region", {name: "Chamada ampliada"}), {key: "Escape"});
    expect(screen.queryByRole("region", {name: "Chamada ampliada"})).not.toBeInTheDocument();
    expect(mocks.instances).toHaveLength(1); expect(mocks.token).toHaveBeenCalledTimes(1); expect(room.disconnect).not.toHaveBeenCalled();
    expect(room.localParticipant.setMicrophoneEnabled).not.toHaveBeenCalled(); expect(room.localParticipant.setCameraEnabled).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", {name: "Sair da chamada"}));
    await screen.findByRole("button", {name: "Preparar chamada"}); expect(room.disconnect).toHaveBeenCalledWith(true); expect(mocks.release).toHaveBeenCalled();
  });
  it("does not arrive or create a room on denied access", async () => {
    mocks.token.mockResolvedValue({ok: false, reason: "no_access"}); render(panel()); await prepare();
    fireEvent.click(screen.getByRole("button", {name: "Entrar na chamada"})); await screen.findByText("Você não tem mais acesso a esta organização.");
    expect(mocks.instances).toHaveLength(0); expect(mocks.arrival).not.toHaveBeenCalled();
  });
  it("keeps arrival unchanged after a media failure and permits retry", async () => {
    mocks.connect.mockRejectedValue(new Error("offline")); render(panel()); await prepare();
    fireEvent.click(screen.getByRole("button", {name: "Entrar na chamada"})); await screen.findByText(/Não foi possível conectar à chamada/);
    expect(mocks.arrival).not.toHaveBeenCalled(); expect(screen.getByRole("button", {name: "Entrar na chamada"})).toBeEnabled();
  });
  it("ends the connection when no safe visual arrival exists", async () => {
    mocks.arrival.mockReturnValue(false); render(panel()); await prepare();
    fireEvent.click(screen.getByRole("button", {name: "Entrar na chamada"})); await screen.findByText(/A sala não tem uma chegada válida/);
    expect(mocks.instances[0].disconnect).toHaveBeenCalledWith(true);
  });
  it("promotes a remote screen share to the full grid width", async () => {
    render(panel()); await join(); const room = mocks.instances[0];
    const track = {kind: "video", attach: vi.fn(), detach: vi.fn()};
    room.remoteParticipants.set("gabriel", {identity: "gabriel", name: "Gabriel", trackPublications: new Map([["screen", {source: "screen_share", track}]]), isMicrophoneEnabled: false, isCameraEnabled: false});
    act(() => room.handlers.get("ParticipantConnected")());
    const tile = screen.getByText(/Gabriel/).closest("li"); expect(tile).toHaveStyle({gridColumn: "1 / -1"}); expect(track.attach).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", {name: "Voltar ao escritório"})); expect(track.detach).not.toHaveBeenCalled();
  });
});
