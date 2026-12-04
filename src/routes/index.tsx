import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, LockKeyhole } from "lucide-react";

const title = "SmartPlace · Escritórios virtuais e salas de aula em 3D";
const description =
  "Reúna sua equipe, participe de aulas ao vivo e acesse materiais direto do navegador.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const environments = [
  {
    title: "Escritório",
    description: "Encontre sua equipe, visite salas e converse no escritório virtual.",
    image: "/smartplace-compacta-renovada.webp",
    alt: "Planta 3D da Compacta, com recepção, sala de reunião e lounge",
    link: "/organizacoes",
    action: "Entrar no escritório",
  },
  {
    title: "Ensino",
    description:
      "Acesse suas turmas, participe de aulas ao vivo e consulte materiais e atividades.",
    image: "/smartplace-campus-renovado.webp",
    alt: "Campus 3D com sala de aula, mesas de grupo e laboratório",
    link: "/ensino",
    action: "Entrar no Ensino",
  },
] as const;

function Home() {
  return (
    <div className="smartplace-home relative isolate flex min-h-screen flex-col">
      <div className="home-cover absolute inset-x-0 top-0 -z-10" aria-hidden="true" />
      <header className="mx-auto mt-8 w-full max-w-6xl px-5 sm:mt-12 sm:px-8">
        <img
          src="/smartplace-logo.png"
          width={1459}
          height={651}
          alt="SmartPlace"
          className="-ml-6 block h-auto w-54 sm:-ml-8 sm:w-68"
        />
      </header>

      <main className="mx-auto w-full max-w-6xl grow px-5 pb-8 sm:px-8 sm:pb-12">
        <div className="grid items-end gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <h1 className="max-w-3xl text-[clamp(2rem,5.3vw,3.75rem)] leading-[1.09] tracking-tight text-balance">
            Escritórios virtuais e salas de aula em 3D
          </h1>
          <p className="max-w-sm text-sm leading-relaxed text-white/85 sm:text-base lg:pb-1">
            {description}
          </p>
        </div>

        <nav
          aria-label="Ambientes do SmartPlace"
          className="mt-6 grid gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-5"
        >
          {environments.map(({ title: name, description: detail, image, alt, link, action }) => (
            <article
              key={link}
              className="relative grid grid-cols-[minmax(0,1fr)_clamp(5rem,27vw,7.5rem)] overflow-hidden rounded-xl border border-white/15 bg-white/5 sm:grid-cols-1 sm:grid-rows-[auto_1fr] sm:rounded-2xl"
            >
              <img
                src={image}
                width={960}
                height={648}
                alt={alt}
                className="order-last h-full min-h-32 w-full bg-[#15171b] object-contain object-center sm:order-first sm:aspect-[20/9] sm:h-auto sm:min-h-0"
              />
              <div className="flex flex-col items-start gap-2 p-3.5 sm:gap-2.5 sm:p-5">
                <h2 className="text-xl leading-tight sm:text-2xl">{name}</h2>
                <p className="text-xs leading-relaxed text-white/75 sm:text-sm">{detail}</p>
                <div className="mt-auto flex flex-col items-start gap-1 sm:min-h-[5.5rem] sm:gap-1.5">
                  <Link
                    to={link}
                    className="home-entry inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold sm:min-h-11 sm:gap-2 sm:px-4 sm:text-sm"
                  >
                    {action}
                    <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 sm:size-4" />
                  </Link>
                  {link === "/organizacoes" && (
                    <Link
                      to="/visita/imersao"
                      search={{ origem: "smartplace" }}
                      className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-white/85 underline underline-offset-4 hover:text-white sm:text-sm"
                    >
                      Conhecer a Sede Empresarial
                      <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </nav>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-2">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-white/80 sm:text-sm">
            <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Acesso restrito aos espaços e turmas para os quais você tem autorização.
          </p>
          <p className="text-xs text-muted-foreground">Demonstração com dados simulados</p>
        </div>
      </main>
      <footer className="border-t border-white/10">
        <p className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4 text-xs text-white/70 sm:px-8">
          Uma plataforma da
          <img
            src="/imersao-virtual-logo.png"
            width={760}
            height={251}
            alt="Imersão Virtual"
            className="h-auto w-28 sm:w-32"
          />
        </p>
      </footer>
    </div>
  );
}
