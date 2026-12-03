# P1 — Escritório e navegação
- [x] Planta versionada da Sede Empresarial: 48 postos, sete setores, diretorias e reunião 6; expansão básica.
- [x] Planta única no 3D e Modo Direto, enquadramento, nomes e atalhos sem movimento durante digitação.
- [x] Contagens/caminhos testados; navegação autenticada, suspensão/retomada e telas verificadas. Mídia ativa/hardware real permanecem validações externas, descritas na entrega.
- [x] Arquivos, evidências, pendências e roteiro individual de cinco minutos em docs/p1-delivery.md.
- [x] Imersão Teste configurada por ID explícito, sem criar/renomear nem migrar.

# P2 — Edição do próprio avatar
- [x] Catálogo enxuto compatível, prévia DOM e peças 3D compartilhadas.
- [x] Perfil salvo no servidor com autoria/opções validadas; atualização por revisão e releitura autorizada.
- [x] Edição em painel sem desmontar chamada; Salvar/Cancelar/Restaurar padrão.
- [x] 48 testes, navegador autenticado, duas abas/reload e negativas reais; limites documentados.
- [x] Resultados/arquivos/roteiro em docs/p2-delivery.md; sem P3/publicação.
- [ ] Validação com segundo usuário: bloqueada pela ausência de segundo membro autorizado em Imersão Teste; roteiro documentado, sem criar acesso.

# P3 — Confiabilidade da colaboração
- [x] Salas do piloto: reunião 6, diretorias e cabine com ocupante único; entrada explícita.
- [x] Convites restritos à chamada, validade/destino e revogação; autorização e isolamento no servidor.
- [x] Cancelar/timeout, reconfirmação de acesso e expiração de presença/ocupação implementados.
- [x] 67 testes e negativas reais de banco; regressões de regras chat/avatar/IA/ensino/Stripe passaram.
- [x] Evidências e roteiro em docs/p3-delivery.md; sem convites reais, gravação, produção ou publicação.
- [ ] Piloto 2–3 pessoas: aguarda contas autorizadas e redes/dispositivos reais; LiveKit não conectou no sandbox. Testar mídia, isolamento real, ejeção, câmera e reconexão.
- [ ] Piloto 4–6: bloqueado até estabilidade comprovada da rodada inicial; nenhuma capacidade homologada.

# Renomeação — SmartPlace
- [x] Atualizar identificação, títulos, metadados, rodapé e nome exibido no faturamento; preservar empresa, visual, preferências e integrações.
- [x] 67 testes passaram; títulos/metadados e telas públicas/autenticadas verificados no navegador. Evidências e retomada em docs/smartplace-rename.md; sem publicação.

# Backend — Planta Compacta opt-in
- [x] Aplicar coluna nullable sem DEFAULT e wrappers separados pelo Lovable, preservando RPCs e organizações existentes.
- [x] 12 testes transacionais em PostgreSQL temporário passaram; assinaturas, tipos, RLS, permissões e hashes das organizações/RPCs existentes conferidos no serviço real.
- [x] Evidências e retomada em docs/compact-office-backend.md; nenhum frontend alterado, organização real criada ou publicação.
