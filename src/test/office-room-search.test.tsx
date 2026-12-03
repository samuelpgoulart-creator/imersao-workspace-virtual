import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OfficeRoomSearch } from "@/components/office/OfficeRoomSearch";

afterEach(cleanup);

describe("office room search", () => {
  const rooms = [
    { key: "reception", name: "Recepção" },
    { key: "meeting", name: "Reunião" },
  ];

  it("finds authorized layout rooms without accents and selects them with Enter", () => {
    const onSelect = vi.fn();
    render(<OfficeRoomSearch rooms={rooms} onSelect={onSelect} />);
    const search = screen.getByRole("searchbox", { name: "Buscar sala" });

    fireEvent.focus(search);
    fireEvent.change(search, { target: { value: "reuniao" } });
    expect(screen.getByRole("button", { name: "Reunião" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Recepção" })).not.toBeInTheDocument();
    fireEvent.submit(screen.getByRole("search", { name: "Buscar salas" }));

    expect(onSelect).toHaveBeenCalledWith("meeting");
    expect(search).toHaveValue("");
  });

  it("shows when there is no match and clears the results with Escape", () => {
    const onSelect = vi.fn();
    render(<OfficeRoomSearch rooms={rooms} onSelect={onSelect} />);
    const search = screen.getByRole("searchbox");

    fireEvent.focus(search);
    fireEvent.change(search, { target: { value: "Biblioteca" } });
    expect(screen.getByRole("status")).toHaveTextContent("Nenhuma sala encontrada.");
    fireEvent.keyDown(search, { key: "Escape" });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(search).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
