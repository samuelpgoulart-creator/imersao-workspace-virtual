import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { installOfficeKeyboard } from "@/components/office/office-keyboard";
import { avatarState } from "@/components/office/avatar-state";
import { getOfficeState, setOfficeState } from "@/components/office/store";
import { StationPanel } from "@/components/office/StationPanel";

let dispose: (() => void) | undefined;
afterEach(() => { cleanup(); dispose?.(); dispose = undefined; setOfficeState({openStation: null, nearbyStation: null}); });
function keyboard(onInteract = (key: string) => setOfficeState({openStation: key})) {
  dispose = installOfficeKeyboard({canMove: () => true, isBusy: () => false, onInteract, onRecenter: vi.fn()});
}
const key = (target: Window | Document | Node, code: string, extra = {}) => fireEvent.keyDown(target, {code, key: code === "Space" ? " " : code === "Escape" ? "Escape" : code.slice(-1).toLowerCase(), ...extra});

describe("office station keyboard", () => {
  it("clears walking on E, ignores repeat, and resumes after closing", () => {
    const interact = vi.fn((key: string) => setOfficeState({openStation: key})); keyboard(interact);
    setOfficeState({nearbyStation: "reception-info"});
    key(window, "KeyW"); expect(avatarState.keys.has("KeyW")).toBe(true);
    key(window, "KeyE"); expect(avatarState.keys.size).toBe(0); expect(getOfficeState().openStation).toBe("reception-info");
    key(window, "KeyW"); expect(avatarState.keys.size).toBe(0);
    setOfficeState({openStation: null});
    key(window, "KeyE", {repeat: true}); expect(interact).toHaveBeenCalledTimes(1);
    key(window, "KeyW"); expect(avatarState.keys.has("KeyW")).toBe(true);
    fireEvent.keyUp(window, {code: "KeyW"}); expect(avatarState.keys.size).toBe(0);
  });
  it("never walks or opens a station while typing, or activates a focused button twice", () => {
    const interact = vi.fn(); keyboard(interact); setOfficeState({nearbyStation: "agent-projects"});
    render(<><input aria-label="Mensagem" /><button>Enviar</button></>);
    const input = screen.getByRole("textbox"); input.focus();
    for (const code of ["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "Space"]) key(input, code);
    key(screen.getByRole("button"), "Space");
    expect(avatarState.keys.size).toBe(0); expect(interact).not.toHaveBeenCalled();
    key(window, "Space"); expect(interact).toHaveBeenCalledWith("agent-projects");
  });
  it("Escape closes the visible station from its text field and returns focus to the map", async () => {
    keyboard();
    function Fixture() {
      const [open, setOpen] = useState(true);
      return <><div tabIndex={0} data-testid="map">Mapa</div>{open && <StationPanel label="Agente de Projetos" stationKey="agent-projects" agent={<input aria-label="Briefing" />} onClose={() => {
        setOpen(false); setOfficeState({openStation: null}); avatarState.keys.clear();
      }} onRestoreFocus={() => screen.queryByTestId("map")?.focus()} />}</>;
    }
    setOfficeState({openStation: "agent-projects"}); render(<Fixture />);
    expect(screen.getByRole("dialog", {name: "Agente de Projetos"})).toBeVisible();
    const field = screen.getByRole("textbox", {name: "Briefing"}); field.focus(); key(field, "Escape");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); await waitFor(() => expect(screen.getByTestId("map")).toHaveFocus());
    key(screen.getByTestId("map"), "KeyW"); expect(avatarState.keys.has("KeyW")).toBe(true);
  });
});
