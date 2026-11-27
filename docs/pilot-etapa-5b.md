# Roteiro do piloto educacional (etapa 5B)

Público: adultos. Duração sugerida: 60 min. Registre dispositivo, navegador, sistema e rede de cada pessoa. Campos de medição ficam **em branco** até o piloto ocorrer — nada foi medido ainda.

## Preparação (configuração necessária)
1. No painel do LiveKit, cadastrar o aviso de eventos (webhook) para `https://<domínio publicado>/api/public/livekit-webhook`, assinado com a mesma API key do projeto. Sem isso, o relatório de participação fica vazio (não há presença inventada).
2. Admin cria curso e turma; matricula 1 professor e os alunos.
3. Professor cria a aula, um material e uma atividade; agenda.

## Roteiro
| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | Professor abre a sala de espera; alunos pedem entrada | Alunos aparecem como Aguardando | |
| 2 | Professor admite e inicia ao vivo | Alunos entram assistindo, sem poder publicar | |
| 3 | Aluno levanta a mão | Professor vê ✋ no topo da lista | |
| 4 | Professor concede fala | Aluno pode ligar o microfone por conta própria (nada liga sozinho) | |
| 5 | Professor suspende | Publicação do aluno é interrompida | |
| 6 | Enquete com 2 opções; alunos votam; professor encerra | Um voto por pessoa; resultado só após encerrar | |
| 7 | Formar 2 grupos e distribuir | Cada aluno é desconectado do plenário e entra no grupo com dispositivos desligados | |
| 8 | Verificar vazamento | Grupo A não ouve/vê o B; chat do A não aparece no B | |
| 9 | Professor visita cada grupo | Entra e sai pelo seletor "Visitar sala" | |
| 10 | Aluno nega permissão de microfone durante a transferência | Entra no grupo mesmo assim, como ouvinte | |
| 11 | Aluno derruba a rede no meio da transferência | Ao voltar, o servidor o leva à sala atual | |
| 12 | Encerrar grupos | Todos voltam ao plenário | |
| 13 | Encerrar aula | Salas fechadas; relatório mostra participação e aprendizagem separadas | |

Medições: latência percebida ___ · falhas ___ · consumo de banda ___ · minutos de participante no LiveKit ___.

## Capacidade
Até 30 participantes **não comprovado**: não houve ambiente com 30 pessoas. Recebimento seletivo de vídeo usa adaptive stream e dynacast do LiveKit (só a qualidade necessária é recebida para vídeos visíveis).

## Acessibilidade pendente
- O estado ao vivo atualiza por consulta periódica (~4 s), não instantaneamente; leitores de tela anunciam só o chat (aria-live).
- Sem legendas/transcrição (fora do escopo).
- Grade de vídeo sem layout dedicado ao palco nem destaque de quem fala para leitores de tela.
- Lista de mãos levantadas não emite som nem anúncio automático para o professor.
- Correção de presença usa campos de hora simples; sem seletor de data.
- Campus 3D não mostra grupos nem palco; tudo é feito no modo direto.
