import { createFileRoute } from "@tanstack/react-router";

import { AdminApp } from "@/components/admin/AdminApp";

export const Route = createFileRoute("/_authenticated/administracao")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração · Imersão Workspace" }, { name: "description", content: "Operação autorizada das organizações do Imersão Workspace." }, { property: "og:title", content: "Administração · Imersão Workspace" }, { property: "og:description", content: "Operação autorizada das organizações do Imersão Workspace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AdminApp,
});
