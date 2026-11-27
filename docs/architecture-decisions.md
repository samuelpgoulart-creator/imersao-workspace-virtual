# Decisões de arquitetura

1. **TanStack Start + Cloudflare Workers** — estrutura suportada pelo projeto; não trocar framework.
2. **Monólito modular** (`src/modules/*`) — sem microsserviços; interfaces pequenas só onde há troca de provedor (mídia, IA).
3. **Domínio puro em `src/domain`** — contratos sem UI nem SDK, reutilizados por cena, modo direto e backend.
4. **Tokens de UI separados dos materiais da cena** — `src/styles.css` vs `src/scene/tokens.ts`.
5. **Layout por dados versionados** (`LayoutTemplate.schemaVersion`) — permissões fora do JSON de layout.
6. **Lovable Cloud como backend único** a partir da etapa 2 — evita dois backends.
7. **Mídia via LiveKit; nunca áudio/vídeo pelo Realtime** — etapa 3.
8. **Datas em UTC, exibição por IANA time zone** (`src/lib/time.ts`).
9. **Sem gradiente institucional** até haver valores oficiais do manual.
