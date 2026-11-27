import { createFileRoute } from "@tanstack/react-router";

import { TeachingApp } from "@/components/teaching/TeachingApp";

export const Route = createFileRoute("/_authenticated/ensino")({
  ssr: false,
  head: () => ({ meta: [{ title: "Ensino · Imersão Workspace" }, { name: "robots", content: "noindex" }] }),
  component: TeachingApp,
});
