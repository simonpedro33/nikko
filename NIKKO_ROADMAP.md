# Nikko — Roadmap & Wishlist (Incremental Releases)

> **Principle:** *Ship small, validate with real evidence, avoid premature architecture.*  
> Each version unlocks only after the previous one meets its acceptance criteria.

---

## v0.1 — Local-First Scout *(Done)*
- [x] TypeScript + Node 22 (`node:sqlite` + `cheerio`) + local Ollama (`0 €/mo`).
- [x] Homepage + high-value subpage crawler (`/programs`, `/grants`, `/calls`, `/events`, etc.).
- [x] Social link extraction (LinkedIn / X) + structured Markdown dispatch output.
- [x] Connected to `v_nikko_queue` and `v_nikko_eval_set` views.

---

## v0.2 — Eval, Hardening & Open-Core Release *(Done — Exit Gate PASS 2026-12-16)*
- [x] Resilient batch loop (`try/catch` per target so dead URLs don't abort a run).
- [x] CLI flags: `--offset <n>`, `--model <name>`, `ORDER BY id` reproducibility, non-overwriting output paths, and execution timing.
- [x] Keep `qwen2.5:14b` as v0.2 baseline (`~23s` on RTX 5080, `0 €/mo`).
- [x] Deterministic JSON mode (`temperature: 0`) + UTC date & past-year edition validator + mutual-exclusion filter (`src/validator.ts`) so expired/closed calls never leak into actionable tables.
- [x] Publish clean Open-Core GitHub repository (`nikko`) excluding `.env`, private DBs, and local prompts.
- **Exit gate — PASS (`2026-12-16`):** `npm.cmd run nikko -- --eval --limit 5` completed in `50 s` (`0 €`, `qwen2.5:14b`) across 5 institutions (`IE University Center for the Governance of Change`, `C Minds`, `Fundación Vía Libre`, `CLACSO`, `Laboratorio para la Ciudad`) with isolated handling, `0` closed/expired calls in actionable tables (2 expired items caught deterministically by `src/validator.ts`), and `0` contradictions.

---

## v0.3 — Institutional Relations Pilot (`edges`) & Minimal Entity Resolution
*Triggered only after v0.2 exit gate is met.*
- [ ] Update `v_graph_edges` so `Type = 'affiliated_with'` and job title (`Role`) is a separate attribute.
- [ ] Extract institutional relationships from `/partners`, `/funders`, `/members`, `/network`.
- [ ] Controlled `relation_type` catalog (`funds`, `partners_with`, `member_of`, `subsidiary_of`, `organizes`, `affiliated_with`).
- [ ] Data hygiene rules: URL in `source`, supporting excerpt in `evidence`, observation date in pilot log, canonical ID ordering (`source_id < target_id`) for `undirected` pairs.
- [ ] Minimal just-in-time entity resolution (normalized web domain + alias check during discovery).
- [ ] **Controlled autopilot:** auto-insert detected relations as `candidate`/`raw` (separate from `verified`) + periodic small-sample audit.
- **Exit gate (10–15 institutions):** ≥ 70% acceptance rate AND ≥ 2 new verifiable routes that change a real outreach/follow-up decision.

---

## v0.4 — Contacts, Open Discovery & Proximity Rings
- [ ] Parse `robots.txt` + `sitemap.xml` before crawling to uncover deep opportunity pages (`0` LLM tokens).
- [ ] Add URL / SSRF safety guard in `fetchHtml` (allow only `http:`/`https:`, block `localhost` and private IPs).
- [ ] Extract verifiable contacts, emails, and LinkedIn profiles from `/team`, `/about`, `/contact` (`data_state = 'raw'`).
- [ ] Add zero-cost open web search fallback (e.g., DuckDuckGo / Brave Free Tier) for sparse websites.
- [ ] Support **Proximity Rings** targeting brief (Local → Regional → International).
- **Exit gate:** verifiable contacts extracted + 1 full expedition completed across a geographic ring.

---

## v1.0 & Future Wishlist *(Not Today — Evidence-Gated)*
- [ ] Outreach & follow-up strategy suggestions tailored to each opportunity family.
- [ ] **Opportunity Feedback Loop:** log real outcomes (`Discovery → Evaluation → Selection → Action → Outcome → Criteria tuning`).
- [ ] **Recursive Improvement / Model Escalation:** local model (`0 €/mo`) logs friction/errors (`errors.jsonl`) and periodically consults a frontier cloud model (e.g., Gemini/Claude/GPT) to propose prompt/code upgrades for human approval.
- [ ] **RSM Agent Anatomy (*Ordo Vivens*):** standardize future agents around the 4 recursive layers (Support/Tools → Processes → Direction → Recursive Feedback).
- [ ] Graph analysis workflows in Gephi / Kumu / NetworkX (once `edges` has real density).
- [ ] Promote `Opportunities` to a first-class relational table (only if `v0.3` proves the need).
- **Exit gate:** full closed loop from discovery to outreach and human outcome feedback.
