import { useRef, useState } from "react";
import { Search } from "lucide-react";

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export function OfficeRoomSearch({
  rooms,
  onSelect,
}: {
  rooms: readonly { key: string; name: string }[];
  onSelect: (key: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = normalize(query);
  const showResults = active && term !== "";
  const matches = showResults ? rooms.filter((room) => normalize(room.name).includes(term)) : [];

  function selectRoom(key: string) {
    onSelect(key);
    setQuery("");
    inputRef.current?.focus();
  }

  return (
    <form
      role="search"
      aria-label="Buscar salas"
      className="relative"
      onFocus={() => setActive(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(false);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (matches[0]) selectRoom(matches[0].key);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && showResults) {
          event.preventDefault();
          setQuery("");
          inputRef.current?.focus();
        }
      }}
    >
      <label className="office-surface flex min-h-11 items-center gap-2 rounded-2xl px-3 lg:gap-3 lg:px-4">
        <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Buscar sala"
          className="min-w-0 flex-1 rounded-sm bg-transparent text-sm placeholder:text-muted-foreground"
          placeholder="Buscar sala"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {showResults && (
        <div className="office-surface absolute top-full z-10 mt-2 max-h-[min(16rem,35dvh)] w-full overflow-y-auto overscroll-contain rounded-2xl p-2">
          {matches.length === 0 ? (
            <p role="status" className="px-2 py-2 text-sm text-muted-foreground">
              Nenhuma sala encontrada.
            </p>
          ) : (
            <ul aria-label="Salas encontradas">
              {matches.map((room) => (
                <li key={room.key}>
                  <button
                    type="button"
                    className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-secondary"
                    onClick={() => selectRoom(room.key)}
                  >
                    {room.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
