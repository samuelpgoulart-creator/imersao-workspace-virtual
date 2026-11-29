import { createFileRoute } from "@tanstack/react-router";

import { OfficeApp } from "@/components/office/OfficeApp";

export const Route = createFileRoute("/_authenticated/escritorio")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Escritório · Imersão Workspace" },
      { name: "description", content: "Escritório local navegável em 3D, com modo direto acessível." },
      { property: "og:title", content: "Escritório · Imersão Workspace" },
      { property: "og:description", content: "Escritório local navegável em 3D, com modo direto acessível." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OfficeApp,
});
