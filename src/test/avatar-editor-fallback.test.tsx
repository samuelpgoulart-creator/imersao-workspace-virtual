import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({useServerFn: (fn: unknown) => fn}));
vi.mock("@/lib/avatar.functions", () => ({saveMyAvatar: vi.fn()}));
import { Preview } from "@/components/office/AvatarEditor";
import { defaultAvatarConfig } from "@/modules/identity/avatar";
afterEach(() => {cleanup(); vi.restoreAllMocks();});
describe("direct-mode avatar preview", () => {
  it("renders an accessible SVG without ever requesting WebGL while 3D is suspended", () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {throw new Error("WebGL must stay suspended");});
    render(<Preview name="Samuel Goulart" config={defaultAvatarConfig()} allow3D={false} />);
    expect(screen.getByRole("img")).toBeVisible(); expect(screen.getByRole("img").tagName.toLowerCase()).toBe("svg"); expect(getContext).not.toHaveBeenCalled();
  });
});
