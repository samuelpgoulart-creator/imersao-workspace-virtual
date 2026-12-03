import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OfficeGuide } from "@/components/office/OfficeGuide";

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("office first-visit guide", () => {
  it("opens on the first visit, remembers dismissal for that account and reopens from Help", async () => {
    const onVisibilityChange = vi.fn();
    const firstVisit = render(
      <OfficeGuide userId="member" onVisibilityChange={onVisibilityChange} />,
    );
    const guide = () => screen.queryByRole("dialog", { name: "Guia de primeiros passos" });

    expect(guide()).toBeVisible();
    expect(onVisibilityChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
    await waitFor(() => expect(guide()).not.toBeInTheDocument());
    expect(onVisibilityChange).toHaveBeenLastCalledWith(false);
    firstVisit.unmount();

    const returnVisit = render(
      <OfficeGuide userId="member" onVisibilityChange={onVisibilityChange} />,
    );
    expect(guide()).not.toBeInTheDocument();
    const help = screen.getByRole("button", { name: "Ajuda do escritório" });
    fireEvent.click(help);
    expect(guide()).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(guide()).not.toBeInTheDocument());
    await waitFor(() => expect(help).toHaveFocus());
    returnVisit.unmount();

    render(<OfficeGuide userId="other-member" onVisibilityChange={onVisibilityChange} />);
    expect(guide()).toBeVisible();
  });

  it("lets visitors dismiss the guide when storage is unavailable", async () => {
    vi.spyOn(window.localStorage, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<OfficeGuide userId="member" onVisibilityChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
