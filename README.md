# Nikko

> *Local-first AI agent for institutional intelligence and opportunity discovery — inspired by Niccolò Machiavelli's diplomatic dispatches.*

**Nikko** is a minimal, zero-framework, local-first TypeScript agent (`Node.js 22+` + native `node:sqlite` + `cheerio` + **Ollama**) that reads organizations from a local SQLite atlas, crawls key institutional pages (`/programs`, `/grants`, `/events`, `/about`, `/contact`), evaluates opportunities through a configurable eligibility rubric, and writes structured Markdown dispatches.

---

## Architecture: Public Engine + Private Intelligence Layer

Nikko follows a **hybrid Open-Core** design so a single public codebase can power a completely private personal or organizational intelligence workspace:

| Layer | Visibility | What lives here |
| :--- | :---: | :--- |
| **Public Engine (`nikko`)** | Open Source (MIT) | Web discovery crawler, Ollama/OpenAI-compatible LLM engine, opportunity & graph extraction, synthetic demo DB, configurable example prompts. |
| **Private Workspace (gitignored / external)** | Private | Your real SQLite Network Atlas (`ATLAS_DB_PATH`), personal strategy & rubric (`prompts/nikko.local.md`), contacts, historical outcomes, and outreach workflows. |

---

## Philosophy
- **Local-First & Zero Cost:** Designed to run on local open-weights models via **Ollama** (`qwen2.5:14b`, `gemma3:12b`, etc.) or any OpenAI-compatible `/v1/chat/completions` endpoint.
- **Zero Bloat:** Pure TypeScript, Node 22 built-in SQLite, no heavy agent frameworks.
- **Evidence-Gated Roadmap:** See [NIKKO_ROADMAP.md](./NIKKO_ROADMAP.md) for incremental milestones (`v0.2` → `v1.0`).

---

## Quick Start (Reproducible from Scratch)

```bash
# 1. Copy example config and prompt
cp .env.example .env
cp prompts/nikko.example.md prompts/nikko.local.md

# 2. Install dependencies
npm install

# 3. Initialize a synthetic demo SQLite Atlas (./data/atlas.db)
npm run init-demo

# 4. Scout 1 organization from the SQLite queue
npm run nikko -- --limit 1

# Useful CLI flags
npm run nikko -- --eval --limit 1 --offset 0
npm run nikko -- --model gemma3:12b --limit 1
npm run nikko -- --url "https://example.org" --name "Example Foundation"
```

---

## License

Released under the [MIT License](./LICENSE) — Copyright © 2026 [Simon HL](https://simonhl.com).
