import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { workspaceModeLabel } from "@/domain/labels";
import type { WorkspaceMode } from "@/domain/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Início · Imersão Workspace" },
      {
        name: "description",
        content: "Escolha o modo do Imersão Workspace: Trabalho ou Ensino.",
      },
      { property: "og:title", content: "Início · Imersão Workspace" },
      {
        property: "og:description",
        content: "Plataforma 3D da Imersão Virtual para trabalho colaborativo e ensino ao vivo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

interface ModeOption {
  mode: WorkspaceMode;
  description: string;
  available: boolean;
}

const modeOptions: readonly ModeOption[] = [
  {
    mode: "work",
    description: "Escritório com recepção, operação, reunião, laboratório XR e lounge.",
    available: true,
  },
  {
    mode: "teaching",
    description: "Campus com turmas, aulas, materiais e atividades. Grupos e palco ao vivo na etapa 5B.",
    available: true,
  },
];

const capabilities: readonly { label: string; state: string }[] = [
  { label: "Contas e organizações", state: "Disponíveis: entre com sua conta" },
  { label: "Presença e chat", state: "Disponíveis para membros da mesma organização" },
  { label: "Chamadas", state: "Não configuradas" },
  { label: "Agentes de IA", state: "Não conectados" },
  { label: "Escritório 3D", state: "Disponível para membros da organização" },
];

function Home() {
  const [selected, setSelected] = useState<WorkspaceMode>("work");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-6 py-4">
          <p className="min-w-0 truncate">
            <span className="font-heading text-lg font-semibold">Imersão Workspace</span>
            <span className="text-muted-foreground"> · Imersão Virtual</span>
          </p>
          <span className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
            Versão piloto
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12 sm:py-16">
        <h1 className="max-w-2xl text-3xl leading-tight sm:text-5xl">
          Encontre pessoas, colabore e acesse seus conteúdos em um espaço compreensível.
        </h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          Versão em construção. Chamadas e agentes ainda não estão conectados.
        </p>

        <fieldset className="mt-12">
          <legend className="font-heading text-xl font-semibold">Escolha o modo</legend>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {modeOptions.map((option) => {
              const isSelected = selected === option.mode;
              const id = `mode-${option.mode}`;
              return (
                <label
                  key={option.mode}
                  htmlFor={id}
                  className={[
                    "block rounded-lg border bg-card p-5 transition-colors",
                    option.available ? "cursor-pointer hover:border-primary" : "cursor-not-allowed opacity-70",
                    isSelected ? "border-primary" : "border-border",
                  ].join(" ")}
                >
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                    <input
                      id={id}
                      type="radio"
                      name="mode"
                      value={option.mode}
                      checked={isSelected}
                      disabled={!option.available}
                      onChange={() => setSelected(option.mode)}
                      className="size-4 accent-primary"
                    />
                    <span className="min-w-0 font-heading text-lg font-semibold">
                      {workspaceModeLabel[option.mode]}
                    </span>
                    <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium">
                      {option.available ? (isSelected ? "Selecionado" : "Disponível") : "Futuro"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{option.description}</p>
                  {!option.available && (
                    <p className="mt-2 text-sm text-muted-foreground">Previsto para a etapa 5.</p>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>

        {selected === "work" && (
          <Link
            to="/organizacoes"
            className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Entrar no escritório
          </Link>
        )}
        {selected === "teaching" && (
          <Link
            to="/ensino"
            className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Entrar no Ensino
          </Link>
        )}

        <section aria-labelledby="status-heading" className="mt-12">
          <h2 id="status-heading" className="text-xl">
            Estado atual
          </h2>
          <dl className="mt-4 divide-y divide-border rounded-lg border border-border">
            {capabilities.map((c) => (
              <div key={c.label} className="grid gap-1 px-5 py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <dt className="font-medium">{c.label}</dt>
                <dd className="text-muted-foreground">{c.state}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t border-border">
        <p className="mx-auto max-w-5xl px-6 py-4 text-xs text-muted-foreground">
          Imersão Workspace é um nome provisório · Imersão Virtual
        </p>
      </footer>
    </div>
  );
}
