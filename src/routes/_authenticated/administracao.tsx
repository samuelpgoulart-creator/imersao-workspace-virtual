import { createFileRoute } from "@tanstack/react-router";

import { AdminApp } from "@/components/admin/AdminApp";

export const Route = createFileRoute("/_authenticated/administracao")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração · SmartPlace" }, { name: "description", content: "Operação autorizada das organizações do SmartPlace." }, { property: "og:title", content: "Administração · SmartPlace" }, { property: "og:description", content: "Operação autorizada das organizações do SmartPlace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AdminApp,
});
