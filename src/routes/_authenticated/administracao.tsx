import { createFileRoute } from "@tanstack/react-router";

import { AdminApp } from "@/components/admin/AdminApp";

export const Route = createFileRoute("/_authenticated/administracao")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração · Imersão Workspace" }, { name: "robots", content: "noindex" }] }),
  component: AdminApp,
});
