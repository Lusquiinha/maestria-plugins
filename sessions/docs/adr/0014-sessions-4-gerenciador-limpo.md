# ADR-0014: sessions 4.0, a sessão é a unidade e o painel tem três colunas

status: accepted (14/12/2026)

A 3.x mostrava o mesmo trabalho em quatro lugares (Pedidos, Pendente, Sua vez/Rodando, Relatórios), errava o estado
(feito por branch velha, feito por modelo num "Sim, acabamos.") e dependia de registro manual que custava tokens e
falhava calado. A 4.0 troca tudo por um gerenciador só:

- A unidade é a **sessão**, pela id estável da conversa do Claude Code (não o tabId, que muda no restart), guardada em
  `sessions.json` na pasta de dados. Os rascunhos de `reports/live.json` entram uma vez; `pedidos.json` e os relatórios
  ficam esquecidos.
- **Uma tela, três colunas fixas**: precisa de você, rodando, feito hoje (com os dias anteriores numa seta). Sem
  Pedidos, Pendente, Relatórios, notificações, cobrança de 24 h, juiz por modelo nem lembrete `UserPromptSubmit` (o
  plugin o tira do `settings.json`). Saem `sessions_pedidos_register`, `sessions_pedidos_attach` e `sessions_card`.
- **Feito só com prova**, e só do que terminou depois que a conversa começou (a regra da ADR-0013): a task que ela
  iniciou (ou a do nome/branch) finalizada depois do início, ou todo PR dela (criado por ela ou com head na branch dela)
  mergeado depois do início; ou um clique do William. Uma resposta que pede algo ao William nunca é feito. Reaberta
  (novo pedido ou "reabrir"), a prova antiga deixa de valer.
- Fora isso, aba parada é **precisa de você**: vermelho para permissão/pergunta na aba, pergunta na resposta, erro,
  interrompida, PR dela aberto e agente sem sinal há 1 h.
- O cartão: título com ir para a aba e "…" no canto, o que você pediu numa linha, o estado numa linha, chips pequenos
  (segundo plano, imagens, PRs, task) e a caixa de mensagem compacta.

Substitui as ADRs 0001, 0002, 0003, 0004, 0005, 0006, 0009, 0010, 0011, 0012 e 0013.
