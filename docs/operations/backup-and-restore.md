# Backup, restauração e expurgo

## Backups da plataforma (Lovable Cloud)
- Um backup automático diário do banco (estrutura e dados), retido por cerca de 14 dias.
- Não há recuperação para um instante arbitrário; restaura-se o snapshot diário mais próximo anterior.
- Restauração: Mais → Database → Manage → Backups → "Restore to this backup". Restaura o banco inteiro **no próprio projeto**, de forma permanente: tudo após o snapshot é perdido e o esquema volta junto.
- Exportação completa do banco: Mais → Database → Manage → Settings → Export data (inclui contas; não inclui arquivos, segredos nem configuração de login).
- Não há arquivos em Storage neste projeto (verificado: nenhum bucket).

## Teste de restauração executado (27/11/2026)
Exercício lógico em transação desfeita ao final: exportação autorizada de uma organização de teste → expurgo → recarga das linhas a partir da exportação → conferência de que documentos e turmas voltaram idênticos e de que a outra organização não foi afetada. Resultado: ALL_OK.

**Pendente (manual):** restauração real de um backup diário em um projeto de homologação (o banco de produção é único; restaurar nele apagaria dados posteriores). Registrar aqui data, snapshot usado, tempo e resultado quando executado.

## Exclusão e expurgo — o que prometemos
- Pedido de desligamento bloqueia o acesso imediatamente e encerra chamadas.
- Os dados ficam 30 dias (exportação/cancelamento); após isso um operador pode expurgar do banco ativo.
- **Cópias em backups diários não são apagadas seletivamente**; expiram sozinhas em até ~14 dias após o expurgo. Prazo total máximo estimado: ~44 dias após o pedido.
- Registros de auditoria guardam apenas id e nome da organização expurgada.
- Não prometemos exclusão imediata de todas as cópias.
