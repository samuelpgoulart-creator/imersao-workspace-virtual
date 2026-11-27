# Runbook de suporte

| Situação | Ação | Onde |
|---|---|---|
| Provisionar cliente piloto | Administração → Plataforma → Provisionar; enviar o link de convite ao e-mail do dono (válido 7 dias) | /administracao |
| Ajustar plano/limites/modos | Administração → Salvar plano (registrado em auditoria; cobrança manual na nota) | /administracao |
| Revogar uma pessoa | Dono/admin em Organizações → Remover (corta dados e expulsa de chamadas, inclusive aulas e grupos) | /organizacoes |
| Suspender cliente (inadimplência, incidente) | Administração → Suspender (bloqueia dados, canais, chamadas e agente; dono ainda exporta) | /administracao |
| Exportar dados para o cliente | Dono → Administração → Exportar (JSON só da organização) | /administracao |
| Desligar cliente | Dono solicita; após 30 dias operador expurga | /administracao |
| "Limite atingido" | Ver uso vs. limite na tabela de uso; ajustar plano se contratado | /administracao |
| Chamadas não conectam | Ver `/api/public/health` (calls), status do LiveKit, firewall/UDP do cliente | — |
| Relatório de presença vazio | Conferir webhook do LiveKit apontando para /api/public/livekit-webhook | Painel LiveKit |

## Alertas
- Monitor externo em `/api/public/health` (sugestão: a cada 5 min; alerta após 2 falhas).
- Painel de uso sinaliza "Acima de 80%" e "Limite atingido" por organização.
- Pendente: envio automático de alertas por e-mail/canal (não implementado).
