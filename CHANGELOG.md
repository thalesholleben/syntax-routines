# Changelog

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Dates are those of the
commit on `main`.

## Unreleased

### Added

- **Fallback profile.** `FALLBACK_CODEX_MODEL`, `FALLBACK_CODEX_EFFORT`, `FALLBACK_CLAUDE_MODEL` and
  `FALLBACK_CLAUDE_EFFORT` set the model and effort of the agent that takes over at the usage limit; without them it
  keeps the CLI default model and the routine's effort. The agent taking over gets the path of
  the run log, to see what the other one already did before repeating an external action, and is told that nobody is
  there to answer questions. Its commands inherit
  `SYNTAX_ROUTINES_FALLBACK_FROM`, `_AGENT` and `_MODEL`, so a notification script can say who did the work.
- **`SYNTAX_ROUTINES_RUN_ID`** in the environment of every agent run: a tool that needs a person's approval can tell it is
  inside a scheduled run and refuse.

- **Claude Opus 5.6 and Sonnet 5.6** (`claude-opus-5-6`, `claude-sonnet-5-6`) in the routine dialog. The 5.5
  models stay in the list and saved routines keep their model.

- **December 2026 models in the routine dialog.** Claude Fable 5.2 (`claude-fable-5-2`) and Haiku 5.5
  (`claude-haiku-5-5`); Codex ASTRA 6.2, SOL 6.2 and TERRA 6.1 (`gpt-6.2-astra`, `gpt-6.2-sol`,
  `gpt-6.1-terra`). The 6.2 models need a recent Codex CLI: with a ChatGPT account, 0.159 refuses them
  and 0.174 runs them. Codex effort now goes up to `xhigh` and `max`, so a Claude routine that falls
  back to Codex keeps its effort instead of dropping to `medium`. `minimal` leaves the list because
  the `gpt-6` models reject it; a routine saved with it now runs with `low`.

- **Headless Linux server.** `service/install.sh` takes `--env-file=<file>`, repeatable (each one
  becomes an `EnvironmentFile=` line in the systemd unit, so a credential reaches the service without
  living in the project) and `--linger` (keeps the user's systemd running with nobody logged in). The runner still
  strips Claude Code session markers from the children's environment but now keeps
  `CLAUDE_CODE_OAUTH_TOKEN` (and the Bedrock, Vertex and Git Bash settings): it is the only way
  `claude -p` authenticates on a machine without a browser. Runbook in
  [docs/runbooks/servidor-linux.md](docs/runbooks/servidor-linux.md).

- **Import keeping routine numbers.** `npm run import -- file.json --keep-ids` creates each routine
  with the `id` from the file, **disabled** (turn it on with `enable` only after turning it off on
  the old machine and its run finished). A missing, non-numeric, repeated or already used id, or an id
  different from the routine with the same name, rejects the whole file; the same routine with the
  same id is skipped, so importing again does not duplicate. `--next-id N` makes the next routine created afterwards start at N or higher. Moving routines to
  another machine no longer renumbers them, so prompts and scripts that cite `#120` stay right.

- **Codex SOL 6.1** (`gpt-6.1-sol`) in the routine dialog. TERRA 5.6 leaves the list: a routine
  already saved with it keeps running, and editing it asks for another model.

- **E-mail on failure, per routine.** A new switch, "E-mail me when it fails"
  (`notifyOnFailure`), in the routine dialog and in the CLI's `add`/`edit`. Off, a failed run stays
  in the history and the log and no e-mail goes out; the other routines keep alerting. Schema v5
  adds the column with `1`, so every existing routine keeps the e-mail, and the API, the CLI and
  the import accept files without the field (it defaults to on). `show` prints the choice.

- **Time window for interval routines.** Two new fields, start time and end time (`windowStart`,
  `windowEnd`). Equal times keep the old behaviour, all day on a grid aligned to midnight. Different
  times run only inside the window, end included, on a grid that starts at the start time ("every
  1 h from 08:00 to 20:00" = 08:00, 09:00 ... 20:00). The end cannot be earlier than the start.
  Schema v4 adds the two columns with `00:00`, so existing routines keep running all day; the CLI
  and import accept files without them.

- **Newer models in the routine dialog.** Claude Opus 5.5 (`claude-opus-5-5`) and Sonnet 5.5
  (`claude-sonnet-5-5`); Codex ASTRA 6, SOL 6 and LUNA 6 (`gpt-6-astra`, `gpt-6-sol`,
  `gpt-6-luna`). The previous ones stay, now labelled with their generation (SOL 5.6, TERRA 5.6,
  LUNA 5.6) because two generations share the same code names. Routines already saved keep their
  model, and the default is still the CLI's own.

- **Operations dashboard.** A third screen with a clickable 24-hour schedule by executor,
  next occurrence, live queue and capacity, 24-hour/7-day/30-day history, error rate,
  average duration, activity chart and failure ranking with direct access to run logs.
  Read-only aggregates include the whole period and keep skipped/canceled runs separate.

- **E-mail setup from Settings.** A dialog for Gmail (app password) or any SMTP server, the sending
  address and the recipient; saving tests the connection before writing anything. A badge shows
  Connected, Failed with the reason (wrong password, server not found, TLS, connection) or Not
  tested, and real alerts update it. The password is encrypted with Windows DPAPI and never comes
  back through the API or the CLI. `.env` keeps working, and the panel account takes precedence.
- **Panel in English and Portuguese**, with a discreet selector on the sign-in screen, at the bottom
  of the sidebar and in Settings. The choice is kept in the browser and in Settings; the API answers
  in the panel's language (`Accept-Language`), and run notes and alert e-mails follow Settings.
  Dictionaries are typed against each other (`client/src/i18n.tsx`, `server/src/i18n.ts`).
- **Search and type filter on the Routines header**: by name (accent and case insensitive) and by
  Claude Code, Codex or Script, and by working folder (shown relative to the root folder, only when
  routines use more than one), with the shown/total count and a Clear filter button.
- **On/off switch on every routine card**, in the top right corner: pause a routine and bring it
  back without opening it. Paused, it leaves the schedule (the queued scheduled runs are canceled on
  the next tick) and "Run now" still works. `PATCH /api/routines/:id/enabled` flips only that flag,
  and `enable`/`disable` in the CLI now take the same path, so a routine whose working folder went
  missing can still be paused instead of only deleted.
- Landing page at [routines.syntaxlab.com.br](https://routines.syntaxlab.com.br) (Portuguese, with
  English at `/en/`); source under `site/`.
- Banner, screenshots with demo data (`scripts/screenshots.mjs`, `--lang en`), Open Graph images in
  Portuguese and English (`scripts/render-og.mjs`), `SUPPORT.md` and this changelog, preparing the
  repository to go public. README in English with a Brazilian Portuguese version.

### Added

- **macOS (beta) and Linux (experimental).** `service/install.sh` registers a LaunchAgent (macOS) or a
  `systemd --user` unit (Linux) that starts at login, plus the app-mode shortcut; `routines.sh` and
  `start.sh` mirror the `.cmd` launchers. The SMTP password goes to the system vault of each platform:
  DPAPI, Keychain (`security`) or Secret Service (`secret-tool`), always over stdin, never in argv. CI
  now runs typecheck, tests, build, e2e, the shell tests and a real install on `macos-latest` and
  `ubuntu-latest`. What a CI machine cannot prove is listed in
  [docs/runbooks/macos-primeira-execucao.md](docs/runbooks/macos-primeira-execucao.md).

### Fixed

- **Both agents at the usage limit: the run waits for whichever comes back first.** With "switch agent automatically"
  on, a run whose fallback agent also hit its limit waited for that agent's reset, even days away, while the routine's own
  agent was back within hours; later occurrences were skipped as "already waiting".

- **Claude's usage limit is recognized in its current wording.** "You've hit your 5-hour limit" (also
  session, weekly, Opus and Sonnet) was treated as a temporary error: the run retried on the same
  agent until it failed and never switched to Codex. The reset is now also read when it comes with a
  date ("resets Dec 12 at 3pm", and Codex's "try again at Nov 27th, 2026 4:30 PM"), and the run note
  shows the day when the wait goes past today.
- **One run per routine waits for the limit.** With no agent available, every new occurrence used to join
  the queue and all of them ran in a row when the limit came back. Now the first one waits and the
  others are skipped, with a note saying why.
- **A failure alert is never delivered twice.** When the whole message had gone out and the SMTP
  server's final reply was lost (timeout, dropped connection), the alert went back to the retry queue
  and could arrive again. Now only failures proven to happen before the message was sent (connection,
  DNS, TLS, login, 4xx/5xx refusal) are retried; an uncertain delivery is kept out of the queue and the
  run note says the alert may have arrived. Each send is reserved in the database before it starts, so an
  app that dies right after the server accepted the alert does not send it again on restart: the leftover
  reservation becomes an uncertain delivery. Schema v3 adds `runs.notify_uncertain_at` and
  `runs.notify_sending_at`. The alert log no longer shows the full recipient address.
- **Timeout and cancel now kill the whole tree on macOS and Linux.** The child runs in its own process
  group and the signal goes to the group: before, only the shell died and the command it had started
  (or the agent's subprocess) kept running.

### Changed

- Index `runs_ended` on the run end time, so the dashboard refresh reads a slice of `runs` instead
  of scanning the table (100 k runs: 53 ms to 18 ms per snapshot).
- Failure alerts that could not be sent are retried n² minutes after the failure (1, 4, 9... up to
  22.8 h) instead of three times in five minutes: an internet outage of a few hours delays the
  alert instead of losing it. The "server not found" reason now also says to check the internet.
- **Failure and test e-mails in the SyntaxLab internal notice layout**: light card, SyntaxLab logo
  from a public URL (the app runs locally, so no attachment), status badge, fields table, the error
  in a monospace box and an "Open the panel" button, in Portuguese or English like the panel. The
  plain-text part is unchanged and still goes along with the HTML. The default sender name is now
  `Routines SyntaxLab` (panel account, and `.env` without `MAIL_FROM_NAME`).

## 0.1.0 · 2026-09-14

First version in daily use.

### Added

- Panel with password login, routine list, history and settings, in the Syntax Ops theme.
- Claude Code and Codex routines (prompt over stdin, permission bypass, model and effort),
  schedule by weekday and time, PC-off policy (skip or run at boot), retry with agent switch on
  usage limit.
- **Script** routines: one command line through `cmd.exe`, exit code decides.
- **Interval** schedule (5 min to 12 h) aligned to midnight.
- **E-mail alert** on failure, SMTP in `.env` and recipient in Settings; test button.
- 30-day retention of runs, keeping the last one of each routine.
- Installation as a logon scheduled task, without elevation, with an app-mode shortcut.
- Routine import from a JSON file (`npm run import`) and `scripts/check-backup.ps1`.
- Schema migration v1 to v2 through SQLite's official procedure.
- **CLI for agents** (`routines.cmd`): `list`, `show`, `settings`, `runs`, `log`, `add`, `edit`,
  `enable`, `disable`, `run-now` and `rm`, through the same validation path as the routes.
- **Skill** for Claude Code and Codex versioned under `skills/`, installable as a plugin or with
  `scripts/install-skill.mjs`, with the `npm run skills:check` gate in CI.
