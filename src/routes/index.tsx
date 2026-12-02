import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  DoorOpen,
  GraduationCap,
  Keyboard,
  LayoutList,
  LockKeyhole,
  MessageSquare,
  UsersRound,
} from "lucide-react";

const description =
  "Conheça o SmartPlace, o escritório virtual da Imersão Virtual. A entrada é exclusiva para membros autorizados.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SmartPlace · Escritório virtual da Imersão" },
      { name: "description", content: description },
      { property: "og:title", content: "SmartPlace · Escritório virtual da Imersão" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const officeFeatures = [
  {
    title: "Salas virtuais",
    text: "Circule pelo escritório e encontre um espaço para se reunir.",
    Icon: DoorOpen,
  },
  {
    title: "Presença da equipe",
    text: "Veja quem está online na sua organização.",
    Icon: UsersRound,
  },
  {
    title: "Chat do escritório",
    text: "Troque mensagens com a equipe no mesmo espaço.",
    Icon: MessageSquare,
  },
] as const;

function Home() {
  return (
    <div className="smartplace-home min-h-screen">
      <header className="border-b border-white/12">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-5 sm:px-8">
          <img
            src="/imersao-virtual-logo.png"
            width={760}
            height={251}
            alt="Imersão Virtual"
            className="my-5 h-auto w-32 shrink-0 sm:my-6 sm:w-40"
          />
          <nav aria-label="Modos do SmartPlace">
            <Link
              to="/ensino"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 px-2.5 text-sm font-medium hover:border-[var(--home-coral)] min-[360px]:px-3 sm:px-4"
            >
              <GraduationCap aria-hidden="true" className="hidden size-4 min-[360px]:block" />
              Entrar no Ensino
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-start gap-6 px-5 pt-10 pb-12 sm:px-8 sm:pt-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-x-14 lg:gap-y-10 lg:pt-20">
        <div>
          <p className="font-heading text-base font-semibold text-[var(--home-coral)]">
            SmartPlace
          </p>
          <h1 className="mt-3 max-w-xl text-[clamp(2.125rem,5.4vw,3.75rem)] leading-[1.12] tracking-tight">
            O escritório virtual da Imersão
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-white/80 sm:text-lg">
            Encontre sua equipe, visite salas e converse em um escritório 3D que você acessa pelo
            navegador.
          </p>
          <p className="mt-6 flex max-w-lg items-start gap-3 text-sm leading-relaxed">
            <LockKeyhole
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--home-coral)]"
            />
            <span>
              <strong className="font-semibold">Acesso exclusivo a membros autorizados.</strong>{" "}
              Entre com sua conta e selecione sua organização.
            </span>
          </p>
          <Link
            to="/organizacoes"
            className="home-entry mt-6 inline-flex min-h-13 w-full items-center justify-center gap-3 rounded-lg px-5 py-3 font-heading text-base font-semibold sm:w-fit"
          >
            Entrar no escritório
            <ArrowRight aria-hidden="true" className="size-5" />
          </Link>
        </div>

        <details className="group rounded-xl border border-white/15 lg:col-span-2 lg:row-start-2">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 font-heading text-sm font-semibold hover:bg-white/5 sm:px-5 [&::-webkit-details-marker]:hidden">
            <BookOpen aria-hidden="true" className="size-5 shrink-0 text-[var(--home-coral)]" />
            Guia de primeiros passos
            <ChevronDown
              aria-hidden="true"
              className="ml-auto size-5 shrink-0 group-open:rotate-180"
            />
          </summary>
          <div className="grid gap-6 border-t border-white/15 p-4 text-sm leading-relaxed sm:p-5 md:grid-cols-2 md:gap-10">
            <section aria-labelledby="navigation-guide">
              <h2 id="navigation-guide" className="flex items-center gap-2 text-base">
                <Keyboard aria-hidden="true" className="size-5 shrink-0" />
                No mapa 3D
              </h2>
              <ul className="mt-3 space-y-2 text-white/80">
                <li>
                  Use <kbd>W</kbd>, <kbd>A</kbd>, <kbd>S</kbd>, <kbd>D</kbd> ou as setas para andar.
                </li>
                <li>
                  Pressione <kbd>E</kbd> ou <kbd>Espaço</kbd> para abrir uma estação próxima e{" "}
                  <kbd>Esc</kbd> para fechá-la.
                </li>
                <li>
                  Use <kbd>+</kbd> e <kbd>−</kbd> para ajustar o zoom, <kbd>C</kbd> para
                  recentralizar e <kbd>M</kbd> para ver a planta.
                </li>
              </ul>
            </section>
            <section aria-labelledby="direct-mode-guide">
              <h2 id="direct-mode-guide" className="flex items-center gap-2 text-base">
                <LayoutList aria-hidden="true" className="size-5 shrink-0" />
                No Modo direto
              </h2>
              <p className="mt-3 text-white/80">
                Use o painel Modo direto para navegar pelo celular ou sem o mapa 3D.
              </p>
              <ul className="mt-3 space-y-2 text-white/80">
                <li>
                  <strong className="text-white">Espaço</strong> reúne salas e estações. Em{" "}
                  <strong className="text-white">Áreas</strong>, selecione{" "}
                  <strong className="text-white">Ir</strong> para visitar uma sala.
                </li>
                <li>
                  Abra <strong className="text-white">Pessoas</strong> para ver quem está online ou{" "}
                  <strong className="text-white">Chat</strong> para ler e enviar mensagens.
                </li>
              </ul>
            </section>
          </div>
        </details>

        <section
          aria-labelledby="office-features"
          className="rounded-2xl border border-white/12 bg-white/4 px-5 py-6 sm:px-7 lg:col-start-2 lg:row-start-1 lg:self-center"
        >
          <h2 id="office-features" className="text-xl">
            O que você encontra
          </h2>
          <ul className="mt-2 divide-y divide-white/12">
            {officeFeatures.map(({ title, text, Icon }) => (
              <li key={title} className="flex items-start gap-4 py-4 last:pb-0">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--home-purple)]">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-white/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
