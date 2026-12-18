# Prompt

Preliminary, automated classification of scholarly journals against the six operational
principles of Diamond Open Access. Each journal's website is read, and each principle is rated
Compliant, Not-compliant, Ambiguous or Not-accessible, with quoted evidence. The results are
then checked by human reviewers in the [review app](../webapp/).

- [`v1.md`](v1.md): the prompt (role, definition of the six principles, navigation checklist,
  rules for evidence, output format).

## Run of 2026-12-15 (`evaluation_files_claude_20261215.json`)

The values below come from the run script (`run.sh` / `una_rivista.sh`) and from the local
Claude Code transcripts of the run.

| Setting | Value |
|---|---|
| Tool | Claude Code 2.1.345, headless mode (`claude -p`), subscription login (no API key) |
| Model | Claude Opus 5.5 (`claude-opus-5-5`). |
| Effort | `medium` (Claude Code default) |
| Thinking | adaptive (the model decides when and how much to think); output limit 128,000 tokens |
| Temperature | not set |
| Tools pre-approved | `WebFetch` only (`--allowedTools "WebFetch"`) |
| Turn limit | 80 per journal (`--max-turns 80`) |
| Journals | 50, one call per journal; 8 in parallel, batches of 40 every 5 hours |

Each call received `v1.md` followed by this note and the journal's name and URL:

### How the websites were read

- **Pages were fetched by Haiku subagents, not by Opus directly.** In every journal, Opus 5.5
  delegated the fetching to Claude Code's built-in `web-fetch` subagent, which runs on
  **Claude Haiku 5.5** (`claude-haiku-5-5`): 86 subagent launches, which made all 685
  `WebFetch` calls. Opus received their reports and wrote the assessment. This is why quotes in
  the results are relayed rather than read by Opus first-hand. Some `site_warnings` say quotes
  are limited to about 125 characters: that limit comes from the fetch tool.
- `WebFetch` returns a processed version of the page, not the raw HTML.
- Tools that were not pre-approved and need permission were refused automatically: all 95
  `Bash` attempts (e.g. `curl`, PDF text extraction) and 2 `Write` attempts.
- `Read` is allowed without approval: it opened 19 PDFs that `WebFetch` had saved. Another 24
  PDF reads failed because `pdftoppm` (poppler) is not installed on the machine.

## Settings that could be changed

Defaults that this run left in place, and could be set on the `claude -p` command line
(`claude --help` lists them all):

| Option | Used | Could be |
|---|---|---|
| `--model` | default (Opus 5.5) | `opus`, `sonnet`, `fable`, or a full name such as `claude-opus-5-5`, to pin the model so later runs stay comparable |
| `--effort` | `medium` | `low`, `high`, `xhigh`, `max`: more reasoning per step, slower and more usage |
| `--tools` | default set (incl. `Agent`, `Bash`, `Read`) | e.g. `--tools "WebFetch,Read"`, so Opus reads pages itself instead of delegating to Haiku subagents, and does not waste turns on refused `Bash` calls |
| `--disallowedTools` | none | e.g. `Agent`, the same effect for one tool |
| `--allowedTools` | `WebFetch` | add tools that need approval, e.g. `Bash(curl:*)` for raw pages |
| `--max-turns` | 80 | higher if journals hit the limit |
| `--append-system-prompt` | none | stable instructions kept outside the user prompt |
| `--fallback-model` | none | a model to use when the main one is overloaded (mixes models in one run) |
| `--output-format` | `text` | `json` / `stream-json` to keep the full trace (turns, tools, cost) next to each result |

Not settable in Claude Code: temperature, top-p and the random seed. Two runs with the same
prompt can therefore give different results.
