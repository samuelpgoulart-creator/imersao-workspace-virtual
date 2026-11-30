# Renomeação para SmartPlace — 30/11/2026

## Escopo e alterações
Somente identificação textual da plataforma: cabeçalhos de início, login, escritório, ensino, administração e organizações; títulos e metadados próprios de todas as páginas, incluindo convites; nome exibido no faturamento. Rodapé: **SmartPlace · Uma plataforma da Imersão Virtual**. Removida a indicação de nome provisório no início, README e especificação vigente.

Imersão Virtual permanece empresa responsável. Tokens, logo, preferências, chaves de armazenamento, avatares, contratos, permissões, preço, IDs do produto/preço e integrações não foram alterados. Nenhuma migração, dependência, configuração externa ou publicação.

## Arquivos
- `src/routes/index.tsx`, `entrar.tsx`, `convite.$token.tsx`, `__root.tsx`.
- `src/routes/_authenticated/{organizacoes,escritorio,ensino,administracao}.tsx`.
- `src/components/{office/OfficeApp,teaching/TeachingApp,admin/AdminApp}.tsx`.
- `src/modules/operations/billing.ts`: somente label; R$ 37/membro/mês e carência preservados.
- `README.md`, `docs/product-spec.md`, `roadmap.md` e este registro. Documentos históricos conservam seus nomes originais.

## Validação executada
- `bunx vitest run --maxWorkers=2`: **67 testes passaram, 12 arquivos**; não foram criados testes de texto/estilo.
- Chromium real em 834 × 674: início, login e página de convite sem aceitar/criar convite; títulos e `og:title` confirmados.
- Sessão autorizada: organizações com organização e membro existentes; navegação por Entrar no escritório; escritório, ensino e administração carregados, com SmartPlace nos cabeçalhos/títulos e sem o nome anterior no conteúdo exibido.
- Faturamento da organização mostra SmartPlace e R$ 37,00 por pessoa por mês. Nenhum Checkout ou pagamento iniciado.
- Revisão do diff: alterações de texto, nenhuma regra funcional ou chave de preferência modificada.

## Limites e retomada
O nome do produto no painel/Checkout/Portal hospedado da Stripe não foi alterado: apenas o nome exibido no faturamento da plataforma faz parte desta entrega. URLs, nome do projeto no editor e nome do repositório não foram alterados. Esta entrega não homologa mídia ou pagamentos e não avança os pilotos pendentes.

Para conferir: abrir início e login; autenticar; abrir Organizações e observar Assinatura; entrar no escritório e navegar para Ensino e Administração. Conferir título da aba e rodapé do início. Para retomar, ler este registro e `roadmap.md`; etapas anteriores continuam independentes desta renomeação.
