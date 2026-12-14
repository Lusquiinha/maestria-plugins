# ADR-0013: concluir por fato só vale para o que terminou depois que a conversa começou

status: superseded by ADR-0014 (accepted 14/12/2026)

Uma conversa conclui por fato (motivo "concluiu", aba que fecha sozinha, desfecho "concluiu" nos relatórios) só quando o
fato aconteceu durante ela: a task do Wiboor foi finalizada depois do início da conversa (`finishedAt` do Wiboor, não o
prazo `endedAt`), ou a conversa viu a task não finalizada e depois FINISHED; e todo PR dela (criado, citado num
prompt ou com head no branch dela) foi mergeado depois do início (`mergedAt` do gh), ou ela o viu aberto antes.

Motivo: em 14/12/2026 a aba "Ticket 91272 — reabrir e responder" fechou sozinha como "concluiu: TASK#92418
finalizada" porque o cwd estava num branch velho de uma task finalizada semanas antes, com a conversa esperando o
William.

Uma resposta que pede algo ao William (pergunta ou bloqueio) é "precisa de você", nunca "concluiu", e a aba não fecha
sozinha.
