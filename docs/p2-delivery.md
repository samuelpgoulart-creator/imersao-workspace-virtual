# P2 — Edição do próprio avatar

## Resultado
Entrega limitada ao próprio perfil: nome de exibição (1–40 caracteres), quatro tons de pele, quatro penteados (sem cabelo, curto, chanel, coque), quatro cores de cabelo, camiseta/jaqueta e nenhum acessório/óculos. As seis paletas antigas continuam disponíveis e fornecem as cores principal/secundária da roupa. Não há cores arbitrárias, uploads, fotos, modelos externos ou marketplace.

Prévia acessível em DOM, inclusive com 3D suspenso; Salvar, Cancelar e Restaurar padrão. Restaurar padrão altera apenas o rascunho da aparência e mantém o nome atual; precisa Salvar para persistir. Cancelar/Escape descartam o rascunho. Nome compacto no mapa, nome completo no perfil e na lista de pessoas.

O editor abre sobre o escritório, sem substituir nem desmontar o painel de chamadas. Dados persistem no perfil da conta; valores antigos nulos mantêm exatamente as duas cores anteriores até o primeiro salvamento explícito. Peças 3D leves são compartilhadas pelo avatar local/remoto; ensino recebe a mesma aparência.

## Segurança e atualização
- `saveMyAvatar` exige sessão e valida entrada estrita; `save_my_avatar` determina autoria por `auth.uid()`, sem argumento de usuário/organização.
- JSON versionado e allowlisted, validado também no banco; trigger protege atualizações antigas de nome/paleta. Campos de privilégios e modelos externos não entram no catálogo.
- RLS original preservada: próprio perfil ou co-membro autorizado para leitura; atualização própria apenas. Aparência não concede permissões.
- Ao salvar, revisiona o perfil. Presence transporta somente a revisão; as demais abas invalidam consultas e releem aparência pelo acesso autorizado. O payload não fornece a aparência confiável. Releitura a cada 30 segundos e na reconexão/foco cobre falhas de sinalização.
- Sem novos canais, Storage, SDKs, serviços, alteração de preço, vagas ou publicação.

## Arquivos
Novos: `src/modules/identity/avatar.ts`, `src/lib/avatar.functions.ts`, `src/components/office/AvatarEditor.tsx`, `src/components/office/AvatarFigure.tsx`, `src/test/avatar.test.ts`, `docs/p2-delivery.md`.

Alterados: `OfficeApp.tsx`, `OfficeScene.tsx`, `appearances.ts`, `store.ts`, `use-office-realtime.ts`, `src/modules/organizations/workspaces.ts`, `src/modules/presence/position.ts`, `src/domain/types.ts`, `src/scene/tokens.ts`, `TeachingApp.tsx`, `TeachingCampus.tsx`, `AGENTS.md`, `roadmap.md`, `docs/implementation-plan.md`.

Migrações aplicadas pela ferramenta do Lovable Cloud:
- `drizzle/migrations/0009_p2_own_avatar.sql`: coluna opcional, validador, salvamento do próprio perfil.
- `0010_p2_avatar_validation_null_guard.sql`: rejeita campos JSON nulos, preservando configuração antiga integralmente nula.
- `0011_p2_legacy_profile_guard.sql`: valida também gravações antigas via perfil.
Tipos e registros de migração foram regenerados automaticamente. Sem criação de tabelas ou migração destrutiva. Reversão de apresentação: usar paletas antigas; não remover coluna com dados sem plano próprio.

## Evidências
- **48 testes passaram**, oito arquivos, dois workers. Seis testes de P2: paletas antigas exatas, catálogo, rejeição de autoria fornecida/nomes inválidos, defaults, renderização das escolhas e nome compacto.
- Build/typecheck automáticos da plataforma: registros finais `build OK`; nenhum build manual.
- Navegador Chromium autenticado como solicitante/dono: Cancelar descartou nome/penteado de rascunho; Restaurar padrão voltou às escolhas base; Salvar persistiu nome/pele/penteado/cor/roupa/óculos/paleta. Resultado foi relido do servidor e pela interface após recarregar.
- Desktop 1280×800 e celular 390×844: prévia/edição e avatar 3D capturados e inspecionados. Sem transbordamento horizontal; no celular, rolar o painel até as paletas/botões. Zero Canvas enquanto editava em Modo Direto.
- Backend real rejeitou penteado inválido, campo de pele nulo, argumento de autoria forjado e edição direta antiga com nome/paleta inválidos.
- Duas abas da **mesma conta** confirmaram atualização de nome/penteado e releitura. Offline/online seguido de reload preservou o perfil. Não é evidência de duas pessoas nem de retomada espontânea de socket sem reload.
- Nome/configuração temporários dos testes foram removidos; perfil original restaurado e relido no banco.
- Skill utilizada: **3d-game**, reutilizando geometrias existentes. Sem geração/compra de assets.

## Pendências
- **Segundo usuário:** não existe outro membro em Imersão Teste; não foram criadas contas/convites/vagas para simular o teste. Atualização do avatar remoto para outra pessoa permanece pendente.
- Chamada ativa durante edição: árvore preservada por implementação; mídia real não reexecutada. Conferir no roteiro abaixo.
- Queda de rede sem reload e múltiplos usuários: verificar no piloto. Teste feito foi duas abas e retorno com reload.
- Prévia DOM é representativa, não rotação 3D; peças e cores do avatar real foram inspecionadas na captura. Fluidez/qualidade em GPU real não homologadas; conferir no equipamento do usuário.
- Orçamento orientativo: 10 créditos, não limite automático. Conferir custo real desta entrega na interface; não foi calculado valor financeiro com base em tempo/testes.

## Roteiro curto para duas pessoas
1. Duas contas já autorizadas entram na **mesma organização**, em navegadores separados. Confirmem presença e nomes; não ampliem vagas sem autorização.
2. Pessoa A abre **Editar avatar**, escolhe penteado/roupa/óculos, muda nome e usa **Cancelar**. Pessoa B não deve receber o rascunho.
3. A reabre, altera e **Salva**. B deve ver nome compacto e aparência atualizados, normalmente pelo sinal de presença; aguarde até 30 segundos para a releitura de recuperação. Use a lista Pessoas para conferir nome completo.
4. A recarrega ou desconecta/reconecta a rede. A aparência salva deve permanecer. B repete sua edição; A acompanha.
5. A suspende 3D pelo **Modo Direto**, edita e salva; depois reativa 3D. Se já estiverem numa chamada iniciada explicitamente, abrir/fechar o editor não deve encerrar a chamada nem ligar dispositivos.
6. **Restaurar padrão** muda só o rascunho; Cancelar mantém o salvo, Salvar aplica o padrão. Registrar navegador/dispositivo e eventuais atrasos.

## Retomada
Executar o roteiro quando houver segundo membro autorizado e registrar atualização remota/chamada real. Corrigir somente falhas reproduzidas de P2. P3, publicação e outros catálogos exigem nova aprovação.
## Refinamento visual do avatar (P2)
- `AvatarFigure` remodelado: proporções adultas, cabeça arredondada, olhos/nariz/boca discretos, tronco/mangas/calça distintos, mãos, calçados, óculos redondos no rosto, materiais foscos.
- Prévia do editor usa o mesmo `AvatarFigure` em vista de três quartos (`AvatarPreview3D`); sem WebGL, mantém a prévia SVG.
- Catálogo, validação, persistência e sincronização inalterados. Sem animação de caminhada existente; nada novo de animação.
- Pendente: verificação visual autenticada no navegador e teste com segundo usuário.
- 2026-11-30: editor de avatar reorganizado conforme tela 05 do documento de propostas (prévia ao lado, tons de pele e cores em amostras, Salvar avatar). Catálogo, validação e persistência inalterados.
