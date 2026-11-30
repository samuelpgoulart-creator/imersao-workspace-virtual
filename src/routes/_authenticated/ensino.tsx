import { createFileRoute } from "@tanstack/react-router";

import { TeachingApp } from "@/components/teaching/TeachingApp";

export const Route = createFileRoute("/_authenticated/ensino")({
  ssr: false,
  head: () => ({ meta: [{ title: "Ensino · SmartPlace" }, { name: "description", content: "Turmas, aulas e estudo colaborativo no SmartPlace." }, { property: "og:title", content: "Ensino · SmartPlace" }, { property: "og:description", content: "Turmas, aulas e estudo colaborativo no SmartPlace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: TeachingApp,
});
