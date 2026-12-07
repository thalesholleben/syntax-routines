# Servidor Linux sem tela (VPS)

Roteiro para rodar o Syntax Routines num servidor Linux ligado 24 h, sem sessão gráfica, com Claude
Code e Codex autenticados pela assinatura. Serve também para levar as rotinas de outra máquina para
lá sem trocar os números delas. Linux segue experimental (README): o que este roteiro não cobre é
ajuste por conta de quem instala.

## 1. Usuário

- Um usuário comum, **sem sudo e fora do grupo `docker`**: agente com acesso total roda com as
  permissões desse usuário, e o Claude Code recusa `--dangerously-skip-permissions` como root.
- Node.js 24.13 ou mais novo no `PATH` desse usuário (nvm, fnm ou pacote do sistema), e os CLIs
  `claude` e `codex` instalados para ele.
- Linger ligado, para o `systemd --user` subir no boot sem ninguém logado. O `install.sh --linger`
  tenta sozinho; se a política da máquina pedir root, quem administra roda uma vez
  `sudo loginctl enable-linger <usuario>`.

## 2. Credenciais dos agentes

- **Claude Code:** `claude setup-token` numa máquina com navegador, na conta que vai pagar as
  rotinas. O token vale um ano. No servidor, guarde-o num arquivo fora do projeto, só do usuário:

  ```sh
  mkdir -p ~/.config/syntax-routines
  umask 077
  printf 'CLAUDE_CODE_OAUTH_TOKEN=%s\n' "<token>" > ~/.config/syntax-routines/env
  chmod 600 ~/.config/syntax-routines/env
  ```

  O runner tira do ambiente dos filhos os marcadores de sessão do Claude Code (`CLAUDECODE`,
  `CLAUDE_CODE_*`), mas deixa passar `CLAUDE_CODE_OAUTH_TOKEN`: é o único jeito de o `claude -p`
  autenticar sem navegador.
- **Codex:** `codex login --device-auth` no próprio servidor; ele mostra um código para digitar no
  navegador de qualquer máquina. O login fica em `~/.codex/auth.json` desse usuário. Não copie esse
  arquivo de outra máquina: duas máquinas renovando o mesmo token acabam derrubando uma à outra.
- Confira antes de instalar: `claude -p "responda ok"` (com o arquivo de ambiente carregado) e
  `codex exec "responda ok"`.

## 3. Instalação

```sh
./service/install.sh --build --env-file="$HOME/.config/syntax-routines/env" --linger
```

O `--env-file` vira `EnvironmentFile=` na unit: o token chega ao serviço sem entrar no projeto, no
`.env` do app nem no histórico do shell. Pode repetir (`--env-file=<segredos> --env-file=<caminhos>`):
uma linha por arquivo, e o último vence quando os dois definem a mesma variável. Trocou o token? Edite o arquivo e
`systemctl --user restart syntax-routines`.

O painel escuta só em `127.0.0.1:4090`. De outra máquina, por túnel SSH:

```sh
ssh -N -L 4090:127.0.0.1:4090 <usuario>@<servidor>
```

e abra `http://127.0.0.1:4090/`. O CLI roda pelo SSH: `ssh <usuario>@<servidor> '<projeto>/routines.sh list'`.

## 4. Levar rotinas de outra máquina sem trocar os números

Prompt, script ou outra rotina que cite `#120` continua certa se a rotina nascer no servidor com o
mesmo número.

1. Na origem, exporte cada rotina com `routines.sh show <id> --json` (ou `routines.cmd` no Windows) e
   monte `{ "routines": [ ... ] }`, mantendo o campo `id`. Ajuste `directory` e `command` para os
   caminhos do servidor.
2. No servidor, com a pasta mãe já definida em Ajustes e as pastas das rotinas no lugar:

   ```sh
   npm run import -- rotinas.json --keep-ids --next-id 1000
   ```

   Toda rotina importada com `--keep-ids` **nasce desligada**, mesmo que o arquivo diga
   `isEnabled: true`: a origem ainda está rodando, e cada máquina tem a própria trava. Id faltando,
   repetido, já usado por outra rotina ou diferente do da rotina de mesmo nome impedem o arquivo
   inteiro; a mesma rotina com o mesmo id é pulada (importar de novo não duplica). `--next-id` faz a
   próxima rotina criada no servidor nascer em 1000 ou mais, longe dos números que ainda valem na
   origem.
3. **Nunca deixe a mesma rotina ligada nas duas máquinas.** Para cada rotina: `disable` na origem;
   espere `show <id> --json` mostrar `activeRun` vazio (desligar não para a execução em curso); só
   então `enable` no servidor. Para voltar atrás, a mesma ordem ao contrário.
