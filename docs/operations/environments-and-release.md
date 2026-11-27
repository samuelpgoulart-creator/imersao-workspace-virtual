# Ambientes, configuração e rollback (etapa 6A)

## Situação real hoje
Lovable Cloud deste projeto tem **uma única instância** de banco/autenticação que atende tanto a pré-visualização quanto o app publicado. Não existe hoje separação física entre homologação e produção. Por isso:

| Ambiente | Como obter | Banco | Uso |
|---|---|---|---|
| Desenvolvimento | Rascunhos (drafts) do projeto, com banco isolado do rascunho quando disponível | Isolado por rascunho | Mudanças em andamento |
| Homologação | **Pendente**: remix do projeto em outro projeto Lovable (copia estrutura, não dados) com seus próprios segredos (LiveKit de teste) | Próprio | Ensaios com dados fictícios, teste de restauração |
| Produção | Este projeto, publicado | Este | Pilotos comerciais |

Até a homologação existir, nenhum cliente real deve ser ativado (regra desta etapa).

## Configuração necessária por ambiente
- Segredos: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (chaves distintas por ambiente).
- Webhook do LiveKit → `<URL do ambiente>/api/public/livekit-webhook`.
- Monitor de disponibilidade → `GET <URL>/api/public/health` (200 = ok, 503 = degradado).
- Primeiro operador da plataforma: concedido manualmente (papel `platform_admin`) por quem administra o projeto; não há autoatribuição.

## Mudanças de banco e rollback
- Migrations são aditivas (colunas novas com padrão, novas tabelas/funções). Não se apagam colunas usadas.
- Rollback de código: restaurar a versão anterior pelo histórico do projeto; o banco continua compatível porque as mudanças são aditivas.
- Rollback de banco: nova migration que reverte a função/política (nunca editar migrations já aplicadas).
- Rollback total de dados: restaurar backup diário (ver backup-and-restore.md) — perde tudo após o snapshot.

## Checklist de liberação
1. Testes automáticos e build ok.
2. Bloco de testes negativos de banco (tests/sql) com resultado ALL_OK.
3. Verificar `/api/public/health`.
4. Publicar manualmente (nunca automático).
