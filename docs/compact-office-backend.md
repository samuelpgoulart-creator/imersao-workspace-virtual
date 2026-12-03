# SmartPlace — Backend da planta Compacta opt-in

Entrega em 03/12/2026, exclusivamente no Lovable Cloud gerenciado.

## Branch e ponto de partida

- Branch ativa: `codex/smartplace-home-preview` (não foi trocada).
- Commit anterior à entrega: `ceb40abdd1030299243f896802edb67c45f3c900`.
- O commit de entrega pode ser encontrado pelo título `Adiciona backend opt-in da planta Compacta sem alterar organizações existentes`.
- Sem merge na main, sem publicação e sem alterações de frontend, login, Ensino, cobrança ou integrações.

## Contratos disponíveis

Coluna `public.workspaces.default_office_layout text`, nullable, sem `DEFAULT`.
Constraint `workspaces_default_office_layout_check`: apenas `NULL` ou `'compact-office-v1'`.

```sql
public.create_workspace_with_compact_office(_name text)
RETURNS uuid

public.provision_workspace_with_compact_office(
  _name text, _template text, _owner_email text, _time_zone text
)
RETURNS TABLE(workspace_id uuid, owner_token text)
```

Ambos são `SECURITY DEFINER`, `search_path = ''`, com referências qualificadas.
Chamam respectivamente `public.create_workspace` e `public.provision_workspace`, sem modificar seus corpos nem seus privilégios. `auth.uid()` continua sendo a identidade autenticada do chamador, inclusive nas chamadas aninhadas; nenhum usuário é substituído por um operador de serviço.

A atualização usa somente o UUID retornado pelo RPC original e ocorre na mesma transação. Falha na marcação desfaz toda a criação. Na provisão, somente `_template IN ('work', 'hybrid')` é marcado; `teaching` segue a criação original e fica com `NULL`. Retorno de provisão mantém exatamente as colunas `workspace_id` e `owner_token`, inclusive o token criado pelo RPC original.

Somente `authenticated` recebeu EXECUTE nos novos RPCs, além do proprietário interno das funções. PUBLIC, anon e service_role não têm EXECUTE neles. A autorização de operador da provisão é reaproveitada integralmente. Nenhuma permissão existente foi alterada.

## Migrações aplicadas pelo Lovable

- `drizzle/migrations/0015_compact_office_opt_in_wrappers.sql`: coluna, CHECK e wrappers novos; sem atualização de dados no momento da aplicação.
- `drizzle/migrations/0016_compact_office_wrappers_authenticated_only.sql`: revoga exclusivamente nos wrappers novos o EXECUTE de service_role, herdado automaticamente dos privilégios padrão do ambiente. Não altera os privilégios padrão do banco nem os RPCs antigos.
- Ambas aplicadas ao banco gerenciado; nenhum pedido de aprovação destrutiva ocorreu.
- Tipos em `src/integrations/supabase/types.ts` regenerados automaticamente pelo fluxo Lovable nas duas aplicações. Não foram editados manualmente.
- Arquivos de histórico/snapshots e ajuste de sintaxe em `drizzle.config.ts` foram produzidos pela ferramenta de migração.

## Evidência real: organizações e comportamento antigo preservados

Consultas SELECT no serviço gerenciado, antes e após as migrações:

| Evidência | Antes | Depois |
|---|---|---|
| Quantidade de organizações | 5 | 5 |
| MD5 do conteúdo de todas as organizações, ordenado por ID, excluindo somente a coluna nova após a aplicação | `ff6724e5885d2eb7836cdd0bfe87bbd1` | `ff6724e5885d2eb7836cdd0bfe87bbd1` |
| MD5 das definições e ACLs de todos os RPCs public anteriores, excluindo somente os wrappers novos após a aplicação | `aa26edc66486064aba5e723f0da53d93` | `aa26edc66486064aba5e723f0da53d93` |
| Organizações com a marca Compacta | Coluna inexistente | 0 |
| RLS / FORCE RLS de workspaces | true / false | true / false |
| SELECT de authenticated | Sim | Sim |
| SELECT de anon | Não | Não |
| UPDATE direto de authenticated | Não | Não |

As duas políticas SELECT de workspaces permaneceram idênticas: `Members read their workspaces` e `Operators read all workspaces`, ambas somente authenticated. ACL da tabela e ACLs das colunas antigas permaneceram idênticas. Todos os defaults e nullabilities anteriores foram comparados e preservados; a coluna nova é `text`, nullable, com default SQL NULL (nenhuma expressão DEFAULT).

Conclusão limitada à evidência: nenhuma organização existente teve conteúdo alterado; não foram criadas organizações reais para teste. O novo frontend ainda não foi conectado aos wrappers por esta entrega, logo os caminhos atuais continuam usando os RPCs atuais, sem marcação automática.

## Testes executados e limites

```bash
bash tests/run-compact-office.sh
```

Resultado: **12 testes passaram** em PostgreSQL local temporário, sem conexão ao Lovable Cloud. O cluster é removido ao concluir. Sem dependências novas.

Regressão adicional: `bunx vitest run --maxWorkers=2` — **93 testes passaram** em 21 arquivos; os 12 testes SQL ficam ignorados nessa execução normal e foram executados separadamente pelo comando isolado acima. Último diagnóstico da prévia: `build OK`.

O teste executa os corpos reais dos RPCs anteriores, extraídos da migração versionada `0005_commercial_pilot_tenancy.sql`, sobre tabelas mínimas e identidade autenticada de teste. Isso é integração SQL local com fixtures, não homologação de criação real no serviço, não teste de UI nem sessão real de login.

Regras verificadas:

1. Coluna nullable, sem DEFAULT, fixture existente mantida com NULL.
2. CHECK rejeita `office-v1`.
3. RPC antigo de criação não marca Compacta.
4. Wrapper de criação marca só o UUID retornado e preserva auth.uid().
5. Provisão work marca Compacta e retorna o token original.
6. Provisão hybrid marca Compacta e retorna o token original.
7. Provisão teaching mantém NULL e retorna o token original.
8. Usuário não operador continua proibido de provisionar e não cria registros.
9. ACL dos dois wrappers: authenticated sim, anon/service_role não; SECURITY DEFINER e search_path vazio.
10. Chamada anônima ou sem identidade autenticada falha.
11. SELECT segue RLS e UPDATE direto é negado.
12. Falha induzida na marcação desfaz organizações, memberships, canais, planos, convites, quotas e auditoria, nos dois wrappers.

A configuração isolada está em `tests/compact-office.config.ts`; o teste está em `src/test/compact-office-backend.test.ts`. Na suíte normal ele fica explicitamente ignorado sem o socket isolado para impedir uso acidental do banco gerenciado.

## Retomada pelo frontend desenvolvido à parte

- Apenas os novos fluxos que devem iniciar Compacta chamam explicitamente os wrappers acima, com a sessão autenticada já existente.
- Ler `default_office_layout` usando o SELECT existente sob RLS. `NULL` significa manter o comportamento legado; `'compact-office-v1'` sinaliza a planta Compacta para o novo frontend.
- Não usar UPDATE direto do cliente nem alterar os RPCs antigos ou seus chamadores nesta entrega.
- Não inferir autorização por layout. A provisão continua exclusiva de operadores já autorizados.
- Não foi validado um fluxo de criação em navegador: requer o frontend externo e criação real, explicitamente fora deste pedido.