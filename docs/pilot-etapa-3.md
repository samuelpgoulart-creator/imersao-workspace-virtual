# Roteiro do piloto interno — Etapa 3 (chamadas por sala)

Escopo: até 10 pessoas simultâneas da Imersão Virtual. Sem gravação, sem transcrição, sem áudio por proximidade.
Preencha somente com valores observados. Campos vazios = não medido.

## 1. Pré-requisitos
- Segredos `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` configurados (projeto LiveKit Cloud ou servidor próprio).
- Contas confirmadas na mesma organização (papéis: 1 owner/admin, membros, 1 guest) + 1 conta em outra organização.

## 2. Participantes e ambiente (preencher)
| # | Pessoa | Papel | Dispositivo (modelo/SO) | Navegador/versão | Rede (Wi-Fi/cabo/4G, Mbps medidos) | Local |
|---|--------|-------|-------------------------|------------------|-----------------------------------|-------|
| 1 | | | | | | |
| … até 10 | | | | | | |

## 3. Casos de aceite
| Caso | Passos | Esperado | Resultado |
|------|--------|----------|-----------|
| A. Chamada com 3 | A, B, C entram em "Reunião" | Os três se veem/ouvem; mic e câmera começam desligados | |
| B. Tela | B compartilha tela | A e C veem a tela; guest não tem o botão | |
| C. Saída | C clica "Sair da chamada" | Luz da câmera de C apaga; C some da grade | |
| D. Remoção | Admin remove B em Organizações | B é ejetado com aviso; ao tentar entrar recebe "sem acesso" | |
| E. Isolamento | D entra em "Lounge"; E (outra organização) tenta | D não recebe tracks da Reunião; E não obtém token | |
| F. Reconexão | Desligar Wi-Fi de A por ~10 s | "Reconectando…" e retorno sem sair; >~30 s encerra com aviso | |
| G. Permissão negada | Bloquear câmera no navegador | Mensagem de permissão negada; demais funções seguem | |
| H. Navegador incompatível | Navegador antigo | Mensagem de incompatibilidade | |
| I. Sem credenciais | Remover segredos (ambiente de teste) | "Configuração pendente"; escritório e chat funcionam | |

## 4. Medições (preencher)
| Métrica | Como medir | Valor |
|---------|-----------|-------|
| Latência boca-ouvido | Bater palmas/relógio na tela, gravar com celular externo | |
| RTT / perda de pacotes | `chrome://webrtc-internals` (candidate-pair, inbound-rtp) | |
| Tempo até entrar | Clique "Entrar" → própria grade visível | |
| CPU/memória do cliente | Gerenciador de tarefas do navegador, 10 pessoas, câmeras ligadas | |
| Banda por pessoa | webrtc-internals bytesReceived/s | |
| Minutos de participante | Painel do provedor após a sessão | |
| Falhas | Lista com horário, pessoa, sintoma | |

## 5. Limites conhecidos
- Token vale 10 min para entrar; quem já está na chamada só sai por remoção ativa (implementada) ou desconexão.
- Mudança de papel (ex.: membro → convidado) só altera permissões de publicação na próxima entrada.
- Grade simples sem paginação; acima de ~10 câmeras o desempenho não foi medido.
- Se a remoção ocorrer por outro caminho que não a tela Organizações (ex.: SQL direto), não há ejeção ativa; o acesso cai na próxima validação (60 s) e não há novo token.

## 6. Serviços e custos a consultar (nada contratado automaticamente)
- LiveKit Cloud: plano gratuito e planos pagos por minutos de participante e banda — consultar livekit.io/pricing na data do piloto.
- Alternativa: LiveKit auto-hospedado (servidor + TURN) — custo de infraestrutura próprio.
- Lovable Cloud: uso atual já existente (auth, banco, realtime).
