import { createFileRoute } from "@tanstack/react-router";

import { OfficeApp } from "@/components/office/OfficeApp";

export const Route = createFileRoute("/_authenticated/escritorio")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Escritório · SmartPlace" },
      { name: "description", content: "Escritório do SmartPlace navegável em 3D, com modo direto acessível." },
      { property: "og:title", content: "Escritório · SmartPlace" },
      { property: "og:description", content: "Escritório do SmartPlace navegável em 3D, com modo direto acessível." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OfficeApp,
});
