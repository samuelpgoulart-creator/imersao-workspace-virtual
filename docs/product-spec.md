# Imersão Workspace — Especificação do produto

Imersão Workspace é o nome provisório de uma plataforma da **Imersão Virtual** (empresa). A SmartView é plataforma da Imersão e não é afetada por este projeto.

## Missão
Permitir que pessoas se encontrem, conversem, colaborem e acessem atividades e conteúdos em um ambiente 3D compreensível, no navegador, sem instalação. Agentes de IA entram depois, com resultados verificáveis.

## Modos sobre o mesmo núcleo
- **Trabalho**: escritórios, pessoas, projetos, tarefas, documentos e agentes.
- **Ensino** (futuro): campus, turmas, aulas, grupos, atividades e assistentes pedagógicos.

Uma organização habilita um ou ambos. Trocar template não altera o domínio de permissões.

## Princípios
- Toda ação essencial existe também no **modo direto** (DOM), sem canvas.
- Nada simulado é apresentado como real; capacidades futuras são marcadas como tal.
- Autorização sempre no backend (banco, realtime, mídia); posição no mapa nunca concede acesso.
- Agentes são identificados como IA e usam credenciais próprias.
- pt-BR na interface, inglês no código; datas em UTC, exibidas no fuso escolhido (padrão America/Sao_Paulo).
- Alvo de engenharia WCAG 2.2 AA, sem declarar conformidade antes de avaliação.

## Jornadas
- Trabalho: convite → autenticação → avatar → escritório → localizar colega → conversa consentida → compartilhar tela → projeto → revisar entrega de agente.
- Ensino: convite da instituição → turma correta → aguardar aula → sala → acompanhar professor → levantar a mão → grupo → entregar atividade.
- Administração: criar organização, convidar, conceder papéis, configurar espaços, acompanhar consumo, remover acessos.

## Envelopes de teste (não são promessas comerciais)
Até 10 simultâneos no piloto interno; depois uma turma de até 30.

## Fora das primeiras etapas
Mundo aberto, múltiplos andares, VR nativa, apps nativos, editor 3D livre, marketplace, gravação, transcrição, cobrança automática, LMS profundo, agentes com ações externas autônomas.

## Arquitetura proposta
- TanStack Start (React 19 + TypeScript), Tailwind v4, componentes acessíveis.
- Cena: Three.js + React Three Fiber + Drei, carregados só no cliente.
- Backend: Lovable Cloud (Postgres, Auth, Storage privado, Realtime, funções de servidor) a partir da etapa 2.
- Mídia: LiveKit (SFU), tokens emitidos pelo backend, a partir da etapa 3.
- IA: chamadas pelo backend via Lovable AI Gateway; execuções longas com fila/worker durável (etapa 4).

## Mapa de módulos (`src/modules`)
| Módulo | Responsabilidade | Etapa |
|---|---|---|
| identity | perfis, sessão | 2 |
| organizations | workspaces, memberships, convites, papéis | 2 |
| spaces | templates, salas, estações | 1 |
| presence | presença e posições efêmeras | 2 |
| media | chamadas por sala (interface + LiveKit) | 3 |
| work | projetos, tarefas, documentos | 4 |
| teaching | turmas, aulas, atividades | 5 |
| agents | agentes de IA | 4 |
| operations | auditoria, cotas, consumo | 6 |

Separação de camadas: `src/domain` (contratos puros), `src/modules/*` (lógica por domínio), `src/scene` (materiais e futura cena), `src/routes` + `src/components` (estado visual/UI).
