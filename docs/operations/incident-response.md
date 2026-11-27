# Procedimento de incidente

1. **Detectar e registrar**: horário (UTC), quem detectou, sintoma, organizações afetadas.
2. **Classificar**: S1 vazamento/indisponibilidade total · S2 função essencial indisponível · S3 degradação.
3. **Conter**:
   - Suspeita de acesso indevido a uma organização → Suspender a organização (corta dados, canais, chamadas e agente imediatamente).
   - Credencial comprometida → remover a pessoa; "Sair de todos os dispositivos"; rotacionar segredos do LiveKit.
   - Problema de código → voltar à versão anterior; mudanças de banco são aditivas.
4. **Erradicar e recuperar**: corrigir via nova migration/código; se houver perda de dados, avaliar restauração do backup diário (ciente da perda posterior ao snapshot).
5. **Comunicar**: informar clientes afetados com fatos verificados; prazos legais aplicáveis (ex.: LGPD — avaliar comunicação à ANPD e titulares) são decisão do responsável jurídico.
6. **Pós-incidente**: relatório com linha do tempo, causa, ações e teste negativo novo em tests/sql.

Fontes de evidência: auditoria administrativa (admin_audit), logs do servidor, eventos de presença, painel do LiveKit.
