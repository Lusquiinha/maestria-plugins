# Merge e deploy

- Suíte completa = testes + linter + formatter + type check + build + tudo que o repo exige.
  maestria-plugins: `npm run check`. MaestrIA-rs: `make clippy test`.
- Verde no head final e `/code-review` feito: `gh pr create` e `gh pr merge`. Vermelho ou não rodado: sem merge,
  reporte o bloqueio.
- Deploy das aplicações está liberado sem pedir OK ao William quando a suíte completa está verde **e** o
  `/code-review` foi feito — mesma barra do merge. Faltou uma das duas: não sobe, reporte o bloqueio.
- Depois do deploy, fique monitorando o cluster até confirmar que a tarefa subiu com sucesso: rollout completo,
  pods/réplicas prontos na imagem nova e sem erro novo no log. Só dê por concluído quando o cluster confirmar;
  se algo falhar no rollout, reporte.
- Depois do merge/deploy: comente e finalize a task do Wiboor no mesmo turno.
