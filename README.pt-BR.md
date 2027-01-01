<p align="center">
  <img src="docs/assets/readme-banner.pt-BR.svg" width="100%" alt="Syntax Routines: rotinas agendadas de Claude Code, Codex e scripts no Windows, macOS e Linux." />
</p>

<h1 align="center">Syntax Routines</h1>

<p align="center"><strong>Suas rotinas de Claude Code, Codex e scripts rodam sozinhas, no horário certo, neste PC.</strong></p>

<p align="center">
  <a href="#instalação">Instalar</a> ·
  <a href="https://routines.syntaxlab.com.br">Site</a> ·
  <a href="skills/README.md">Skill para o agente</a> ·
  <a href="https://syntaxlab.com.br">SyntaxLab</a> ·
  <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/thalesholleben/syntax-routines/actions/workflows/ci.yml"><img src="https://github.com/thalesholleben/syntax-routines/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licença-MIT-1e9dc8?style=flat-square&amp;labelColor=171717" alt="Licença MIT" /></a>
  <a href="#pré-requisitos"><img src="https://img.shields.io/badge/Windows-10%20%7C%2011-a0a29a?style=flat-square&amp;labelColor=171717" alt="Windows 10 ou 11" /></a>
  <a href="#pré-requisitos"><img src="https://img.shields.io/badge/macOS-13%2B%20(beta)-a0a29a?style=flat-square&amp;labelColor=171717" alt="macOS 13 ou mais novo, beta" /></a>
  <a href="#pré-requisitos"><img src="https://img.shields.io/badge/Node.js-24.13%2B-a0a29a?style=flat-square&amp;labelColor=171717" alt="Node.js 24.13 ou mais novo" /></a>
  <a href="skills/README.md"><img src="https://img.shields.io/badge/skill-Claude%20Code%20%2B%20Codex-1e9dc8?style=flat-square&amp;labelColor=171717" alt="Skill para Claude Code e Codex" /></a>
</p>

Você cadastra quem executa (Claude Code, Codex ou uma linha de comando), os dias, a hora ou o
intervalo e o que fazer. No horário, o app executa no seu PC, sem pedir permissão, dentro da
pasta que você escolheu, e manda um e-mail quando algo falha. Tela bloqueada não interrompe
nada. Não existe servidor, conta nem nuvem: um processo local, um banco SQLite e um painel em
`127.0.0.1`.

## Estado do projeto

Em uso diário desde 14/09/2026, com sete rotinas migradas do Agendador de Tarefas do Windows
(esteiras de publicação, resumos diários e conferência de backup). A versão atual é a 0.1. O que
está verificado é o que os gates provam a cada commit: a suíte do vitest (agendador sobre um
SQLite real, migração, runner com CLIs falsos e scripts reais, HTTP, CLI), o smoke no Chrome com
agente falso, os testes de shell e de PowerShell e uma instalação de verdade, em `windows-latest`,
`macos-latest` e `ubuntu-latest`, mais o gitleaks no histórico.

**O Windows é a plataforma de uso diário. O macOS está em beta e o Linux é experimental**: tudo que
uma máquina de CI consegue provar está verde nos dois, mas ninguém rodou ainda num Mac de verdade,
com um ciclo completo de login. O que falta conferir, e como conferir se você tem um Mac, está em
[docs/runbooks/macos-primeira-execucao.md](docs/runbooks/macos-primeira-execucao.md). Não há canal
de suporte com prazo; veja [SUPPORT.md](SUPPORT.md).

## O que ele faz

- **Painel de operação.** Próximas 24 horas por executor, execuções e fila atuais,
  sucessos, falhas, taxa de erro, duração média e rotinas que precisam de atenção.
  Clique em uma faixa da agenda para ver os eventos ou abra o log de uma execução.
  Histórico de 24 horas, 7 dias ou 30 dias. [Definições das métricas](docs/features/dashboard.md).

- **Três tipos de rotina.** Claude Code e Codex recebem um prompt e rodam com acesso total no
  diretório escolhido, com o modelo e o esforço que você definiu. **Script** recebe uma linha
  de comando (como você digitaria no terminal: cmd no Windows, `sh` no macOS e no Linux) e roda no
  diretório escolhido, sem janela; código de saída 0 conclui, qualquer outro é falha.
- **Hora fixa ou intervalo.** "Seg a Sex às 09:00" ou "a cada 15 min" (de 5 min a 12 h) nos dias
  marcados, na grade alinhada à meia-noite. O intervalo pode ficar limitado a uma janela: "a cada
  1 h das 08:00 às 20:00" roda às 08:00, 09:00 ... 20:00 e não fora dela.
- **PC desligado no horário.** Cada rotina de hora fixa escolhe "Pular esta vez" ou "Executar ao
  ligar", com o atraso definido em Ajustes. Perdeu várias vezes, só a mais recente conta.
- **Limite de uso dos agentes.** Até três tentativas. Com "Trocar de agente automaticamente"
  ligado, cai para o outro agente e, com os dois no limite, espera quem volta primeiro; desligado,
  espera o horário de reset. Só uma execução por rotina
  espera: as ocorrências do meio são puladas. `FALLBACK_CODEX_MODEL`, `FALLBACK_CODEX_EFFORT` e o par
  `FALLBACK_CLAUDE_*` (no `.env` ou no ambiente do serviço) dizem com que modelo e effort roda quem assume, e
  essa execução leva `SYNTAX_ROUTINES_FALLBACK_FROM`, `_AGENT` e `_MODEL`, para os seus scripts saberem.
  Toda execução de agente leva também `SYNTAX_ROUTINES_RUN_ID`: a ferramenta que exige aprovação de uma pessoa pode recusar ali.
- **Aviso por e-mail.** Toda execução que termina em falha (código de saída, timeout, limite
  esgotado, diretório fora da pasta mãe, app encerrado no meio) gera um e-mail com a rotina, o
  erro e o link do painel. Sucesso não avisa. Cada rotina tem a chave "Avisar por e-mail quando
  falhar", ligada por padrão: desligada, a falha fica no histórico e no log, sem e-mail, para a
  rotina cuja falha você acompanha por outro caminho. A conta que envia é configurada num modal em Ajustes
  (Gmail com senha de app, ou qualquer servidor SMTP), testada ao salvar, com um selo que diz
  Conectado ou por que falhou. Aviso que não conseguiu sair (internet fora, por exemplo) é
  tentado de novo por até 24 h: a queda atrasa o aviso em vez de perdê-lo.
- **Pausar sem apagar.** Um interruptor no canto do cartão liga e desliga a rotina na hora, e o CLI
  faz o mesmo com `enable` e `disable`. Pausada, ela sai da agenda e a fila agendada dela é
  cancelada, mas "Executar agora" continua valendo.
- **Histórico e log** de cada execução no painel e pelo CLI, com retenção de 30 dias. Com muitas
  rotinas, o cabeçalho tem busca pelo nome e filtros por tipo e por pasta.
- **Português ou inglês.** Um seletor discreto na tela de login e no pé da barra lateral troca o
  painel inteiro; a escolha vale também para as notas das execuções e para o e-mail de aviso.
- **Um agente cuida disso por você.** O CLI e a skill deixam o Claude Code ou o Codex consultar,
  sugerir e, com a sua confirmação, cadastrar rotinas.

## Prévia do produto

Dados de demonstração, gerados por `node scripts/screenshots.mjs` em uma instalação
descartável; nenhuma rotina real aparece aqui. As mesmas telas em inglês estão no
[README.md](README.md).

### Rotinas

![Lista de rotinas com quatro cartões: dois scripts, uma rotina Claude Code e uma Codex, com próxima execução e histórico](docs/assets/screenshots/rotinas.png)

### Nova rotina de agente

![Modal de edição de uma rotina Claude Code: executor, modelo, esforço, dias, hora e prompt](docs/assets/screenshots/modal-agente.png)

### Rotina de script por intervalo

![Modal de edição de uma rotina de script a cada 15 minutos, com o comando e o diretório](docs/assets/screenshots/modal-script.png)

### Ajustes

![Ajustes: pasta mãe, binários, execuções em paralelo, e-mail de aviso e estado do agendador](docs/assets/screenshots/ajustes.png)

## Pré-requisitos

- Windows 10 ou 11, macOS 13 ou mais novo (beta), ou Linux com sessão `systemd --user` (experimental).
- Node.js 24.13 ou mais novo.
- `claude` e `codex` instalados e autenticados no seu usuário (só para rotinas de agente).
- Chrome ou Edge, para o atalho em modo app (opcional).
- Só no Linux: um chaveiro de sessão (`libsecret-tools` com GNOME Keyring ou KWallet) para salvar a
  senha do e-mail pelo painel; sem ele, o caminho do `.env` continua valendo.

## Instalação

Windows, em um PowerShell comum, na pasta do projeto (não precisa de administrador):

```powershell
git clone https://github.com/thalesholleben/syntax-routines.git
cd syntax-routines
.\service\install.ps1 -Build
```

macOS e Linux, em um terminal (não precisa de `sudo`):

```bash
git clone https://github.com/thalesholleben/syntax-routines.git
cd syntax-routines
./service/install.sh --build
```

O script instala as dependências, gera o build e registra o serviço que sobe no seu login, sem
janela e reiniciando se cair: tarefa agendada no Windows, LaunchAgent no macOS, unit
`systemd --user` no Linux. Ele também cria o atalho `Syntax Routines` (área de trabalho no Windows,
`~/Applications` no macOS, menu de aplicativos no Linux). No primeiro acesso você cria a senha do
painel; depois, em Ajustes, define a pasta mãe e clica em **Configurar e-mail**.

Num servidor Linux sem tela (VPS, sem sessão gráfica), veja
[docs/runbooks/servidor-linux.md](docs/runbooks/servidor-linux.md): `--env-file` para o token do Claude
Code, `--linger`, o túnel SSH até o painel e a importação de rotinas de outra máquina com os mesmos
números.

- **Abre como app, não como aba.** O atalho chama o Chrome (ou o Edge) em `--app=`, então a
  janela vem sem barra de endereço e com o ícone do Syntax Routines na barra de tarefas.
- **E-mail.** Em Ajustes, **Configurar e-mail** abre um modal: Gmail (com senha de app, que exige
  a verificação em duas etapas) ou outro servidor SMTP, o e-mail que envia e quem recebe os avisos.
  Ao salvar, o app testa a conexão antes; o selo mostra Conectado, Falhou com o motivo ou Não
  testado, e os avisos de verdade também o atualizam. A senha vai para o cofre do seu sistema, nunca
  em claro no banco: DPAPI no Windows, Chaves (Keychain) no macOS, Secret Service no Linux. Ela nunca
  volta pela API nem pelo CLI. O botão "Enviar e-mail de teste" usa o mesmo caminho do aviso de falha.
- **E-mail pelo `.env` (opcional).** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
  `SMTP_PASS`, `MAIL_FROM_EMAIL` e `MAIL_FROM_NAME` continuam valendo (copie o `.env.example` para
  `.env`); a conta salva no painel tem prioridade. Mudou o `.env`: rode `install.ps1` (ou
  `install.sh`) de novo, sem `-Build`/`--build`.
- O app só roda com o seu usuário logado: se o PC ligar e ninguém entrar, as rotinas esperam o
  logon. Tela bloqueada não interrompe nada.
- Remover: `.\service\uninstall.ps1` ou `./service/uninstall.sh`. Os dados em `data/` ficam.
- Sem instalar o serviço: `npm install`, `npm run build` e depois `start.cmd` (ou `./start.sh`).
- No macOS e no Linux o serviço é registrado com o `PATH` do terminal onde você rodou o script: é
  assim que ele acha `node`, `claude` e `codex`. Instalou algum deles depois? Rode o script de novo.

## Deixar um agente cuidar das rotinas

O app tem um CLI e uma skill para Claude Code e Codex. Com os dois instalados, o agente enxerga
as rotinas, sugere agendar o que você repete e cadastra depois que você autoriza.

```powershell
.\routines.cmd list                 # rotinas, agenda, próxima execução e como terminou a última
.\routines.cmd runs 4 --limit 5     # histórico de uma rotina
.\routines.cmd log 187              # a saída de uma execução
.\routines.cmd add rotina.json      # cria (o agente só faz isso depois do seu sim)
```

No macOS e no Linux os mesmos comandos rodam por `./routines.sh`. `list`, `show`, `settings`,
`runs` e `log` leem; `add`, `edit`, `enable`, `disable`, `run-now` e `rm` escrevem. Aceita `--json` nas leituras, usa a mesma validação das rotas da API e não pede a
senha do painel. `routines.cmd --help` mostra tudo.

A skill é o que faz o agente usar isso sozinho, e é ela que proíbe criar, alterar ou apagar
rotina sem a sua confirmação. Em Claude Code, sem clonar nada:

```
/plugin marketplace add thalesholleben/syntax-routines
/plugin install syntax-routines@syntax-routines
```

Para o Codex, ou a partir de um clone (ou da própria pasta do app): `node scripts/install-skill.mjs codex`.
Detalhes, instalação manual e o que a skill ensina: [skills/README.md](skills/README.md).

## Ferramentas incluídas

**Importar rotinas de um arquivo.** Para cadastrar várias de uma vez (ou migrar tarefas do
Agendador do Windows), escreva um JSON no formato de
[docs/exemplos/rotinas-exemplo.json](docs/exemplos/rotinas-exemplo.json) e rode
`npm run import -- caminho\para\rotinas.json`. Usa a mesma validação das rotas, resolve
`directory` relativo à pasta mãe, recusa o arquivo inteiro se qualquer item for inválido e pula
rotina com nome já existente.

No macOS e no Linux, `npm run import -- caminho/para/rotinas.json`.

Migrando uma tarefa do Agendador do Windows: cadastre a rotina de script com o mesmo comando e
diretório, execute uma vez por "Executar agora", **desative** a tarefa antiga
(`Disable-ScheduledTask`) para não rodar em dobro, e só a remova depois de um ciclo verde.

**Conferir um backup (só Windows).** `scripts/check-backup.ps1` lê um `latest.json` de backup (campos
`status`, `started_at`, `error`) e sai com 1 quando o último backup falhou, está velho demais ou
travou em `running`. Cadastrado como rotina de script diária, vira aviso por e-mail quando o
backup não funcionou:

```
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\check-backup.ps1 -LatestJson D:\Backups\logs\latest.json
```

## Por que este projeto existe

Quem trabalha com agentes de código acumula trabalho que se repete: o resumo de toda manhã, a
fila que precisa ser conferida a cada 15 minutos, a varredura semanal do repositório. Deixar
isso no Agendador de Tarefas espalha lógica por `.ps1` que ninguém lembra de onde veio, e
deixar no chat significa pedir de novo toda semana. O Syntax Routines coloca tudo em um lugar
só, com histórico, aviso de falha e um CLI que o próprio agente sabe usar.

Comercialmente é uma extensão do Syntax Ops, o painel da SyntaxLab para despachar trabalho a
agentes. Tecnicamente é independente: repositório, banco e processo próprios, sem nenhuma
dependência de outro produto. O público é quem opera Claude Code ou Codex no dia a dia e quer
que parte desse trabalho aconteça sem ninguém olhando.

## Arquitetura em uma olhada

| Camada | Tecnologia | Responsabilidade |
| --- | --- | --- |
| Painel | React 19, Vite, Tailwind 4 | Login, rotinas, histórico, ajustes |
| API e agendador | Express 5, `node:sqlite` | Sessão, validação (zod), tick de 30 s, fila, retry, retenção |
| Executores | `claude`, `codex`, `cmd.exe` ou `/bin/sh` | Prompt por stdin com bypass de permissões, ou linha de comando; o filho roda em grupo de processos próprio, então o timeout mata a árvore inteira |
| E-mail | nodemailer + cofre do sistema (DPAPI, Keychain, Secret Service) | Aviso de falha pela conta SMTP salva em Ajustes (ou do `.env`) |
| Instalação | PowerShell + Agendador, ou shell + launchd / `systemd --user` | Serviço no login, sem elevação, atalho em modo app |
| Agente | CLI (`dist/routines.mjs`) + skill | Leitura e escrita pelo mesmo caminho das rotas, sem senha |

O agendador materializa as ocorrências desde o último tick, aplica a política de PC desligado
e despacha com um claim atômico (uma execução por rotina, teto global de paralelismo). Mais em
[AGENTS.md](AGENTS.md), que lista as invariantes que não se quebram.

## Desenvolvimento

| Comando | O que faz |
| --- | --- |
| `npm run dev` | API com reload (`--dev`) + painel Vite em http://127.0.0.1:5190 |
| `npm run typecheck` | TypeScript do servidor, do cliente e de `scripts/` |
| `npm test` | vitest: agenda, agendador com SQLite real, migração, runner com CLIs falsos e scripts reais (inclusive o grupo de processos no macOS e no Linux), e-mail com transporte falso e o cofre real do sistema, HTTP, subida, importação e CLI |
| `npm run build` | typecheck + `dist/client` + `dist/server/index.mjs` + `dist/routines.mjs` |
| `npm run e2e` | smoke no Chrome instalado com agente falso, script real e um SMTP falso local (precisa do build; capturas em `e2e/.output`) |
| `npm run test:ps1` | Windows: `service/listener.test.ps1` (processos reais numa porta livre, sem admin) e `scripts/check-backup.test.ps1` |
| `npm run test:sh` | macOS e Linux: `service/listener.test.sh`, os mesmos casos com processos reais |
| `npm run skills:check` | confere os pacotes de skill contra o CLI de verdade (comando documentado que não existe reprova) |
| `npm run routines -- <cmd>` | o CLI em desenvolvimento, sem precisar do build |
| `node scripts/screenshots.mjs` | regera as imagens deste README numa instalação descartável (`--lang en` para as do README em inglês) |
| `node scripts/make-icons.mjs` | regera os ícones do app a partir de `public/brand/syntax-x.svg` |

Testes e e2e usam só pastas temporárias, não tocam em `data/`, não chamam Claude ou Codex de
verdade e não mandam e-mail (o e2e limpa `SMTP_*` do ambiente, aponta `ENV_FILE` para um
arquivo vazio e configura o e-mail contra um SMTP falso em 127.0.0.1). O CI roda tudo isso em
`windows-latest`, `macos-latest` e `ubuntu-latest`, instala e desinstala o serviço de verdade no
macOS, e passa o gitleaks no histórico.

## Modelo de segurança

- O servidor escuta só em `127.0.0.1`, exige uma senha (scrypt) para tudo além de
  `GET /api/auth/state`, `POST /api/auth/setup` e `POST /api/auth/login`, e guarda `Host` e
  `Origin` em toda a API.
- Quem tem a senha do painel, ou acesso à pasta do app, dispara Claude Code e Codex com
  `--dangerously-skip-permissions` e comandos arbitrários no PC, dentro da pasta mãe. O painel é
  uma superfície de execução: trate a senha como a senha da sua conta no computador.
- Diretório sempre por caminho real: junction ou symlink para fora da pasta mãe é recusado, e
  pastas do sistema são bloqueadas.
- O único segredo é a senha do SMTP. Salva em Ajustes, ela vai para o cofre do sistema antes de
  chegar ao banco (DPAPI no Windows, Chaves no macOS, Secret Service no Linux) e nunca sai do
  servidor; no `.env`, fica fora do git. O destinatário dos avisos fica no banco.

Relato de vulnerabilidade: [SECURITY.md](SECURITY.md). Não abra issue pública para isso.

## Mapa do repositório

```text
server/src/   API Express 5, agendador, runner dos CLIs e de scripts, e-mail, banco node:sqlite
client/src/   painel React 19 + Tailwind 4 (Login, Rotinas, Ajustes)
scripts/      CLI do agente, importação, skill (install e check), check-backup.ps1, capturas e ícones
skills/       pacotes de skill do Claude Code e do Codex, instaláveis daqui
service/      instalar/desinstalar o serviço de login: .ps1 (Windows) e .sh (macOS, Linux)
e2e/          smoke no Chrome e agente falso
public/       manifesto do modo app, marca e ícones
docs/         exemplos, imagens do README e registro de namespaces CSS
```

## Documentação

- [Invariantes e comandos para agentes que mexem no código](AGENTS.md)
- [Skill para o agente e como instalar](skills/README.md)
- [Exemplo de arquivo de importação](docs/exemplos/rotinas-exemplo.json)
- [Histórico de versões](CHANGELOG.md)
- [Como contribuir](CONTRIBUTING.md) e [suporte](SUPPORT.md)

## Contribuição

Issues e pull requests são bem-vindos. Mudança em código passa pelos gates de
[Desenvolvimento](#desenvolvimento); mudança no CLI atualiza a referência da skill no mesmo
commit, ou `npm run skills:check` reprova. Leia [CONTRIBUTING.md](CONTRIBUTING.md) e
[AGENTS.md](AGENTS.md) antes de abrir um PR.

## Licença

[MIT](LICENSE) © 2026 SyntaxLab Tecnologia LTDA.
