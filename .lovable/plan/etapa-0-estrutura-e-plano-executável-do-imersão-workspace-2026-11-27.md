# Etapa 0 — Estrutura e plano executável do Imersão Workspace

Objetivo: primeira versão executável com a base mínima, sem schema do produto, sem SDK de mídia ou IA e sem publicação.

## O que será entregue
1. App web (TanStack Start + React + TypeScript + Tailwind) — o projeto ainda está vazio, então será criado com a estrutura padrão da Lovable.
2. Tela inicial utilizável, em pt-BR:
   - Identificação textual provisória "Imersão Workspace · Imersão Virtual" (sem logo, sem gradiente).
   - Seletor de modo: **Trabalho** (ativo, leva ao escritório — ainda "em construção: etapa 1") e **Ensino** com rótulo "Futuro" e desabilitado.
   - Selo "Modo local" e aviso de que não há participantes, chamadas nem agentes conectados.
   - Totalmente operável por teclado, foco visível, respeita movimento reduzido.
3. Tokens de marca: preto #0D0D0D, branco, cinza #888888, coral #FF4B3E, roxo #7D4096; Poppins SemiBold (títulos) e Montserrat (corpo) com alternativas de sistema. Tokens de cena 3D em arquivo separado.
4. Contratos de tipo: Workspace, Space, Room, Workstation, HumanParticipant, AgentParticipant, mais tipos de layout versionado e status (disponível/focado/ausente).
5. Documentação: README, docs/product-spec.md, docs/implementation-plan.md (etapas 0–6 com critérios de aceite), docs/architecture-decisions.md, e o plano do escritório local (etapa 1).

## Fora desta etapa
Banco de dados, login, presença, chat, LiveKit, IA, cena 3D, Three.js. Lovable Cloud só será ativado na etapa 2.

## Riscos e dependências
- Fontes oficiais não enviadas: uso Google Fonts equivalentes.
- Logo oficial não enviado: identificação só em texto até recebê-lo.
- Gradiente: o manual não traz valores exatos do magenta; não será aplicado até haver referência oficial.
- Backend: Lovable Cloud (Postgres, Auth, Storage, Realtime) cobre o proposto; LiveKit exigirá conta e chaves na etapa 3.
- Agentes duráveis (etapa 4) podem exigir worker externo — decidir quando chegar lá.
- Three.js/R3F só no cliente (SSR) — tratado na etapa 1.

## Detalhes técnicos
Arquivos previstos:
```text
src/routes/__root.tsx          shell, fontes, metadados pt-BR
src/routes/index.tsx           tela inicial e seletor de modo
src/styles.css                 tokens de UI (oklch/hex da marca)
src/modules/
  identity/ organizations/ spaces/ presence/ media/
  work/ teaching/ agents/ operations/   (index.ts com fronteiras; vazios onde futuro)
src/domain/types.ts            contratos Workspace, Space, Room, Workstation,
                               HumanParticipant, AgentParticipant, LayoutTemplate (versão, limites,
                               entradas, salas, obstáculos, estações)
src/scene/tokens.ts            materiais/cores da cena separados da UI
src/lib/time.ts                formatação UTC → fuso escolhido (Intl, padrão America/Sao_Paulo)
docs/product-spec.md, docs/implementation-plan.md, docs/architecture-decisions.md
README.md, AGENTS.md           regras de arquitetura com justificativa
```
Aceite: projeto abre, build e typecheck passam, tipos compilam, etapa 1 delimitada no plano.
