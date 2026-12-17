# Pi configs

Portable snapshot of personal [Pi](https://pi.dev) harness configuration.
Linux/macOS use GNU Stow; Windows copies the same files. No credentials, sessions,
memory data, or installed dependencies are included. Installers download selected external skills separately; their contents are not stored in this repository.

## Contents

```text
pi/.pi/agent/
  settings.json        # Unpinned plugin sources; no device/changelog state
  models.json          # Optional Ollama provider metadata (not enabled in model cycle)
  APPEND_SYSTEM.md     # Caveman Ultra instruction
  mcp.json             # Context7 MCP endpoint
  active-memory.json   # JSON memory + subscription Luna + OpenRouter embeddings
  lsp.json             # Go, basedpyright, C/C++, YAML, JSON servers
  prompts/             # /grill-with-me, /grill-with-docs, /lplan command aliases
install.sh             # Linux/macOS: Stow + plugin/skill installation
install.ps1            # Windows: copy + plugin/skill installation
```

Snapshot refreshed from the live system on 2026-12-16: `openai/gpt-6-astra`,
OpenAI-only model cycling, medium thinking, current compaction preferences and
five installed package sources. Ollama metadata remains available, but its old
plugin and web-search plugin are no longer in the live package list. The repo-only
`lsp.json` is intentionally preserved. Changelog/device state, auth, sessions,
memory contents and stale `pi-ollama.json` runtime state are excluded.
`APPEND_SYSTEM.md` enables Caveman Ultra by default in newly started Pi chats;
a trusted project's `.pi/APPEND_SYSTEM.md` can override this global file.

Active Memory is the only memory integration: its existing JSON vector store
feeds automatic investigation steering. No separate memory server is required.

## Installed plugins

Versions below describe the source machine at snapshot time, not install pins.
Installers reconcile the unpinned `packages` list in `settings.json` using
`pi update --extensions`. New machines may receive different versions.

| Plugin | Source | Observed version/ref |
| --- | --- | --- |
| Billion Context | `npm:billion-context` | Not recorded; added to restore configuration |
| LSP | `npm:pi-lsp` | `0.1.7` |
| Ponytail | `git:github.com/DietrichGebert/ponytail` | `96608e078b2d5ea607c5c3b8b5a54d1c1fba6846` |
| Active memory | `npm:pi-active-memory` | `1.9.0` |
| Caveman | `git:github.com/v2nic/pi-caveman` | `2480692ffabddc3d1efec8eb822e664ff7e0e5ef` |

Package-bundled skills are installed with their plugins. Review third-party
plugins before installing: extensions execute code, and installation requires
network access.

## External skills

Installers install four [Matt Pocock](https://github.com/mattpocock/skills)
skills: `grill-me`, `grill-with-docs`, plus required `grilling` and
`domain-modeling`. Other lock-tracked Matt skills are removed **for Pi only**;
other sources (for example `find-skills`) are preserved. They also install
[`lplan`](https://github.com/lucasmeijer/lucas-skills) from Lucas Meijer.
`lplan` and the two support skills are command-only (not advertised for automatic
model invocation). Prompt aliases under `prompts/` expose `/grill-with-me`,
`/grill-with-docs`, `/lplan` without loading skill bodies until called. The
canonical Matt name is `grill-me`, not `grill-with-me`.

The Skills CLI stores skills under `~/.agents/skills/`. Sources and CLI are
unpinned; future installs may change contents. `scripts/finalize-skills.mjs`
limits removal to names whose lock source is `mattpocock/skills`, then marks
support skills and lplan command-only. Review third-party changes before
reinstalling; installing/updating skills separately can undo those flags.

## Prerequisites

- Close Pi before restoring config.
- Install Node.js **22.19+**, npm (including `npx`), Git, and Pi. One supported Pi install method:
  `npm install -g --ignore-scripts @earendil-works/pi-coding-agent`.
- Linux/macOS: install GNU Stow through your package manager, for example
  `brew install stow` or `sudo apt install stow`.
- Windows: use PowerShell with `pi` available on `PATH`.
- Leave `PI_CODING_AGENT_DIR` unset: these installers target the default home layout.
- Back up existing config and move conflicting destination files aside. Installers
  refuse Pi config conflicts; they do not merge existing settings or replace credentials.
  Existing runtime directories and unrelated files can remain.

## Linux / macOS

From this repository:

```bash
bash ./install.sh
```

The script checks conflicts with Stow's dry run, then runs:

```bash
stow --no-folding --dir="$PWD" --target="$HOME" pi
pi update --extensions
npm install --prefix "$HOME/.pi/agent/lsp-servers" --no-save --package-lock=false --ignore-scripts basedpyright yaml-language-server vscode-langservers-extracted
npx --yes skills add mattpocock/skills --global --agent pi --skill grill-me --skill grill-with-docs --skill grilling --skill domain-modeling --yes
npx --yes skills add lucasmeijer/lucas-skills --global --agent pi --skill lplan --yes
node scripts/finalize-skills.mjs
```

The installer also installs prompt aliases and preserves unrelated global skills.
`--no-folding` links individual config files, not whole directories. Pi's runtime
files therefore stay under your actual home, not inside this repository. Keep the
repository in place while linked. Pi edits to linked configs can change tracked
files; review `git diff` before committing, especially for secrets or device state.

To remove only the links, from the repository:

```bash
stow --delete --no-folding --dir="$PWD" --target="$HOME" pi
```

This does not uninstall plugins or external skills, or delete runtime data.

## Windows

`pi-lsp` 0.1.7 looks for `PI_AGENT_DIR` or `HOME`, not Windows `USERPROFILE`.
Set its agent directory once, then restart your terminal and Pi so they inherit it:

```powershell
[Environment]::SetEnvironmentVariable('PI_AGENT_DIR', (Join-Path $HOME '.pi/agent'), 'User')
```

From this repository in the new PowerShell terminal:

```powershell
.\install.ps1
```

The script checks LSP config discovery and all six destination files before copying them to
`$HOME\.pi\agent`, then installs the plugins and external skills. No administrator access or Stow is
needed. If local execution policy blocks the script, review it first, then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Manual alternative: copy the **contents** of `pi/`, including its hidden `.pi`
directory, into your user profile after backing up conflicting files. Do not copy
the outer `pi` directory itself. Then run `pi update --extensions` and the external
skills command above from your home.
Windows copies are independent: later edits do not update this repository.
Rerunning `install.ps1` refuses existing config files, even identical ones; to
retry plugin installation alone, run `pi update --extensions`.

## After restoring

1. Start `pi` and use `/login` to authenticate separately.
2. Optional Ollama metadata remains in `models.json`, targeting the local OpenAI-compatible endpoint. Ollama models are not enabled in the default model cycle, and the native `pi-ollama` plugin is not installed by this snapshot.
3. Memory extraction, validation and steering relevance share `openai/gpt-5.6-luna`,
   using the existing OpenAI subscription login. Embeddings use
   `perplexity/pplx-embed-v1-0.6b` through OpenRouter: set `OPENROUTER_API_KEY`
   outside this repository and maintain API credit. Memory contents are not restored.
   Existing installations switching models must approve re-embedding at Pi startup;
   declining or a failed migration disables Active Memory for that session.
4. Context7 uses its public MCP URL; no token is included. No web-search plugin
   is configured in this snapshot.
5. Use `pi list` to inspect configured plugins.

If plugin installation fails, deployed configs remain in place. Fix the network
or prerequisite issue, then run `pi update --extensions` from your home directory.
If external skill installation fails, retry the `npx` command above. Existing
configs and plugins remain installed. No automatic rollback or synchronization
is performed.

## One memory store, one steering system

Active Memory keeps records and vectors in `~/.pi/agent/active-memory/vectors.json`.
No SQLite, Hindsight server, second memory plugin, or synchronization is needed.
The helper uses the original subscription Luna model; the main Pi model is
unchanged. No separate extraction/steering LLM adapter is needed. This route
previously returned occasional non-JSON ACP text or provider errors; restoring
its configuration does not fix those upstream failures. Check `/memory-status`.

Say `Запомни: моя основная рабочая клавиатура — Kinesis Advantage360` (with your
actual fact). A narrow prompt exception permits the factual payload of a
`remember`/`запомни` request while still rejecting task instructions, secrets,
and transient claims. This is model-mediated capture, not an unconditional save
command. Check persistence with `/memory` or `/memory-list`; `/memory-status`
reports errors. Global/project scope and deduplication remain Active Memory's.

### Explicit `/remember <fact>` command (local 1.9.0 patch)

Apply the guarded patch after installing/reinstalling `pi-active-memory` **1.9.0**:

```sh
node scripts/apply-active-memory-remember.mjs
```

Then run `/reload` or restart Pi. Use `/remember My primary keyboard is a Kinesis Advantage360.`
with your actual fact. This awaits the same user capture pipeline without starting
an assistant turn; it still uses the configured helper LLM and embeddings. It reports
`Saved` only after capture returns a positive persisted count. Zero means already
present or rejected (including minimum length/durability/safety checks). Errors do
not confirm a save; multiple extracted facts may have partially persisted, so check
`/memory-list` before retrying. Capture must be enabled and initialized. `/memory-pause`
pauses automation only, not this explicit command. User provenance is retained.

The patch shares the serial capture queue with automatic input and snapshots context
before queuing. It adds no backend and changes no models, credentials, or memory data.
The script backs up `src/index.ts` as `src/index.ts.remember-1.9.0.bak`, refuses unknown
source/version changes, and is safe to rerun. Package updates/reinstalls can overwrite
the patch; reapply for 1.9.0 and reload. Other versions require reviewing/updating the
patch, not bypassing its guards. Installers do not apply this local patch automatically.

Offline verification (Node 22.13+ and the installed, patched package required):

```sh
node tests/test-active-memory-remember.mjs
```

This executes the actual command/shared capture seam with a fake engine, then the real
MemoryEngine with fake providers and temporary JSON storage. It also checks patch
application and guards. No live APIs or live memory database are used. It does not
exercise Pi's full extension loader, UI, or live provider behavior.

Saved facts feed the existing steering pipeline. A fact still present in the
active context is intentionally suppressed; fresh same-session memories also
have a default 30-minute recall gate. Retrieval and relevance are model-dependent,
not guaranteed on every turn. Restart Pi after changing configuration or removing
the Hindsight extension. Hindsight data under `~/.hindsight` and
`~/.pg0/instances/pi-hindsight` may remain as inactive backups; this setup does not
read or delete them.

## Language servers

`pi-lsp` adds diagnostics after edits and model tools for hover, definitions,
references, and symbols. Both installers deploy `lsp.json` and install unpinned
basedpyright, YAML, and JSON server packages under `~/.pi/agent/lsp-servers`.
Node launches their entry points directly, avoiding Windows `.cmd` shims.
The extra `lsp-server` argument supplies the script-name slot expected by their
CLI parsers. YAML uses dynamic import because its entry point is ESM.

Install Go and LLVM/clangd separately, then ensure `gopls` and `clangd` are on
Pi's `PATH`:

```bash
go install golang.org/x/tools/gopls@latest
```

Go installs `gopls` in `GOBIN` or `$(go env GOPATH)/bin`; add that directory to
`PATH`. Install clangd with your OS package manager (for example
`sudo apt install clangd`, `brew install llvm`, or `scoop install llvm`).
Ensure the LLVM `bin` directory is on `PATH` if your package manager does not add it.

| Files | Server | Notes |
| --- | --- | --- |
| `.go` | gopls | Requires `go.mod` or `go.work` |
| `.py`, `.pyi` | basedpyright | Requires Python/interpreter dependencies for accurate analysis |
| C/C++ sources and headers | clangd | Generate `compile_commands.json` for accurate include paths and flags |
| `.yaml`, `.yml` | yaml-language-server | Supports YAML schemas |
| `.json`, `.jsonc` | vscode-json-language-server | JSON and JSON-with-comments |

Except Go, servers use Pi's working directory as workspace root, including
standalone files. Start Pi at the project root. For CMake projects, generate
`compile_commands.json` with `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`; if it lives
under `build/`, expose it at the project root or configure clangd through `.clangd`.
Headers ending in `.h` default to C; override the mapping in project `.pi/lsp.json`
for C++-only projects. No automatic schema associations or custom compiler flags
are imposed.

For an existing Pi setup, **do not rerun the conflict-rejecting installer**.
With Pi closed, back up any existing `~/.pi/agent/lsp.json`, copy
`pi/.pi/agent/lsp.json` there, then run:

```bash
pi install npm:pi-lsp
npm install --prefix "$HOME/.pi/agent/lsp-servers" --no-save --package-lock=false --ignore-scripts basedpyright yaml-language-server vscode-langservers-extracted
```

The same commands work in PowerShell; also set `PI_AGENT_DIR` as shown in the
Windows section, including for manual/existing installations. Restart Pi after adding servers or changing
`PATH`. Ask Pi to inspect a definition or hover to verify server startup;
`lsp_diagnostics` alone only reads cached diagnostics. Project `.pi/lsp.json`
overrides matching server IDs and requires trust. Global config can launch
programs without a project trust prompt; review changes before deploying.

If server installation fails, rerun the `npm install` command above; deployed
configs remain. Native Go/LLVM dependencies and language environments are not
installed or upgraded by these scripts.

## Updating the snapshot

Edit tracked files directly, or manually copy reviewed, sanitized config back
from Windows. Keep `settings.json` limited to portable preferences and plugin
sources; do not copy device IDs, changelog history, API keys, or auth files.
The Stow package ignores all agent files except the six listed above, but Git
ignore rules do not detect secrets pasted into tracked files.

Pi package sources live in `settings.json`; update the inventory table when
changing them. Do not copy machine-specific absolute extension paths into portable
settings. External Matt Pocock skills are downloaded by the install scripts,
not snapshotted. There is no automatic snapshot job.

## Checks

With Python 3, Bash, and GNU Stow installed:

```bash
python3 -m unittest discover -s tests -v
node tests/test-finalize-skills.mjs
bash -n install.sh
```

Windows installer checks, from PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\test-install.ps1
```

Tests use temporary homes and fake `pi`/`npx` commands; they do not install plugins
or skills, contact providers, or modify your live Pi configuration. Run the
PowerShell test in a fresh process as shown; it temporarily replaces that process's
home variable and `pi`/`npx` commands.

Optional **paid live memory check** (Node and the globally installed Active Memory
package required):

```bash
node tests/check-active-memory.mjs --live
```

This separate check explicitly uses GPT-4.1 Nano on OpenRouter, not the configured
subscription Luna. It does not validate the live helper's authentication or ACP
route and never changes its configuration. It sends synthetic facts to OpenRouter, exercises the installed
capture/validation, JSON persistence, semantic recall, context suppression and
steering-payload construction, then deletes its temporary store. It never writes
the live memory database. It does not exercise Pi's actual mid-turn message delivery;
model-dependent assertions can fail even when connectivity works.
