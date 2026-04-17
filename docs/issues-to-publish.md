# Roadmap — issues to publish

Fourteen ideas to turn Council Debate from a toy into a proper research lab. Each block is formatted so you can copy-paste it directly into a new GitHub issue. Labels are suggested, not mandatory.

---

## 1. Automated meta-evaluation of the conversation

**Labels:** `enhancement`, `research`, `good first issue`

**Why.** Right now the only way to tell if a debate converged on something useful is to re-read the whole transcript. A scheduled meta-pass that reads the history and produces a structured critique (unresolved points, agreements, open questions, suggested next turn) would make the tool meaningfully more useful and is the single most requested research hook.

**Proposed approach.**
- Add a "Summarise & suggest next" button to the UI.
- Wire it to a new `/api/meta` endpoint that takes the full transcript and returns a structured JSON object: `{ agreements: string[], unresolved: string[], openQuestions: string[], suggestedNext: { agentId, rationale } }`.
- Render the result as a collapsible panel above the controls.

**Acceptance criteria.**
- Button visible after 3+ turns; disabled earlier.
- Provider and model for the meta-agent configurable in `config/agents.ts` (a new `metaAgent` export).
- Output also included in the Markdown transcript download under an "Auto-evaluation" section.

---

## 2. Structured telemetry per turn (JSONL)

**Labels:** `enhancement`, `research`, `observability`

**Why.** For any downstream analysis (cost studies, latency comparisons, provider benchmarking) we need raw data, not Markdown. A per-turn JSONL log is the lowest-common-denominator artefact for that.

**Proposed approach.**
- Extend the `/api/chat` response to include, on stream end, a final `data: { telemetry: {...} }` frame with `{ agentId, provider, model, inputTokens, outputTokens, latencyMs, startedAt, finishedAt, costEstimateUsd }`.
- Client accumulates these into an array; download button emits both `council-debate-*.md` and `council-debate-*.jsonl`.
- Cost estimation: a small lookup table in `lib/pricing.ts` with the user's best-effort rates.

**Acceptance criteria.**
- JSONL file opens cleanly in DuckDB / pandas / jq.
- Token counts are provider-reported (not estimated) wherever the SDK exposes them.
- Schema versioned with a `schemaVersion` field.

---

## 3. Experiment mode: A/B agent configurations

**Labels:** `enhancement`, `research`

**Why.** This is the core feature that justifies calling the project a "lab". Users should be able to run the same starting prompt through two different `agents.ts` configurations and see the debates side by side.

**Proposed approach.**
- New route `/experiment` that takes two agent-config files (uploaded JSON or selected from a saved list) and the same starting prompt.
- Runs both debates in parallel, renders two threads side by side.
- Produces a diff-style report at the end (length, cost, final agreements, a qualitative LLM-judged comparison).

**Acceptance criteria.**
- Minimum viable version: fixed number of turns, no user interjections.
- Export includes both transcripts plus the comparison report.

---

## 4. Persist and reload sessions

**Labels:** `enhancement`

**Why.** Sessions currently evaporate on tab close. Any real use (research, iterating on a plan over days) needs persistence.

**Proposed approach.**
- Store full session state (messages + a snapshot of the agent config at creation time) in `localStorage`, keyed by a session id.
- Add a "Sessions" gallery screen listing saved debates with timestamps and prompt preview.
- "Load session" reopens it with the frozen agent config, so replays are reproducible even if `agents.ts` has since changed.

**Acceptance criteria.**
- Opening an old session shows the original agent names/models even if the current `agents.ts` differs.
- Optional SQLite backend tracked as a separate follow-up issue.

---

## 5. UI-level agent editor

**Labels:** `enhancement`, `ux`

**Why.** Editing a TS file and restarting the dev server is a real friction point for non-developer users who want to play with prompts.

**Proposed approach.**
- "Edit agents" modal allowing name, system prompt, provider, model and colour changes.
- Overrides stored in `localStorage`; `config/agents.ts` acts as the default baseline.
- "Reset to defaults" button.

**Acceptance criteria.**
- Changes take effect without a page reload.
- Edits are reflected in the transcript export (under an "Overrides" section if they differ from the baseline).

---

## 6. Configurable number of agents

**Labels:** `enhancement`

**Why.** The code assumes three agents in several places (round-robin, default colour assumptions, layout). To support N agents the assumptions need to be stated and tested.

**Proposed approach.**
- Audit `app/page.tsx` for array-length assumptions.
- Ensure the controls row wraps cleanly for 5+ agents.
- Add a smoke test with 1, 2, 5 and 8 agents.

**Acceptance criteria.**
- Works end-to-end with `agents.ts` containing anywhere from 1 to 10 entries.

---

## 7. i18n — English UI

**Labels:** `enhancement`, `i18n`, `good first issue`

**Why.** UI and default prompts are in Italian; this is a hard blocker for international contributors and users.

**Proposed approach.**
- Extract all user-facing strings into `locales/it.json` and `locales/en.json`.
- Add a language selector in the header; remember choice in `localStorage`.
- Default agent system prompts ship in both languages; the selected locale determines which are used when `agents.ts` is in its default state.

**Acceptance criteria.**
- No user-visible Italian strings remain when `en` is active.
- README updated to remove the "UI is in Italian" note.

---

## 8. Shareable transcript export

**Labels:** `enhancement`

**Why.** Researchers will want to share debates without exposing their bespoke system prompts or API metadata.

**Proposed approach.**
- New "Export for sharing" button with two toggles: "Include system prompts" and "Include provider/model info".
- Output as self-contained HTML with embedded CSS, so it can be opened from disk or pasted into a gist.

**Acceptance criteria.**
- Shared HTML renders identically to the in-app thread.
- Disabled metadata is fully stripped (grep for leaks).

---

## 9. Tool use / function calling for agents

**Labels:** `enhancement`, `research`

**Why.** A debate on a plan often needs external facts (a calculation, a web search, a file lookup). Without tool use, agents fabricate.

**Proposed approach.**
- Add an optional `tools: ToolDefinition[]` field to the `Agent` interface.
- Implement a minimal set first: `web_search`, `calculator`, `read_url`.
- Each provider's tool-calling API is wired in `app/api/chat/route.ts`; the UI shows tool invocations inline.

**Acceptance criteria.**
- At least one agent in the default config uses `web_search` and shows tool calls in the transcript.
- Tool calls are captured in the JSONL telemetry (issue #2).

---

## 10. Cost and rate-limit guardrails

**Labels:** `enhancement`, `reliability`

**Why.** Easy to burn real money with a runaway debate on an expensive model. Easy to get rate-limited on providers with strict quotas.

**Proposed approach.**
- Per-session USD budget configurable in the setup screen; hard stop when exceeded.
- Per-provider retry with exponential backoff on 429/503.
- User-visible status chip ("retrying Anthropic in 4s…") instead of a silent hang.

**Acceptance criteria.**
- Budget overrun shows a clear modal and prevents further calls.
- Retries never exceed `maxDuration = 120`s configured in [app/api/chat/route.ts](app/api/chat/route.ts).

---

## 11. Tests and CI

**Labels:** `testing`, `ci`, `good first issue`

**Why.** No tests today. Any future refactor is high-risk.

**Proposed approach.**
- Vitest for unit tests (start with the transcript builder and the history serialiser).
- Playwright for a smoke e2e that stubs the provider SDKs with canned streams and verifies the UI renders the conversation.
- GitHub Action: `lint + typecheck + test` on PR and on push to main.

**Acceptance criteria.**
- CI badge green on main.
- Coverage reported (not gated) on PRs.

---

## 12. Dockerfile + docker compose

**Labels:** `enhancement`, `devex`

**Why.** "Clone + `docker compose up`" is a much lower barrier than "install Node, npm, env file, …" for users who want to try the tool quickly.

**Proposed approach.**
- Multi-stage Dockerfile (build + runner).
- `docker-compose.yml` that reads keys from `.env.local`.
- Document in README under Quickstart.

**Acceptance criteria.**
- Image under ~200 MB.
- `docker compose up` starts a working instance on port 3000 from a fresh clone.

---

## 13. Documented experiment recipes

**Labels:** `research`, `docs`

**Why.** The README claims "research lab"; we should back it up with reproducible worked examples.

**Proposed approach.**
- Create `docs/experiments/` with three write-ups:
  1. "Does the Critic role improve plan quality? — blind rating experiment."
  2. "Same debate, three providers — stylistic and substantive differences."
  3. "Flat history vs. structured messages — does format affect convergence?"
- Each write-up: setup, `agents.ts` config, raw JSONL telemetry, findings, limitations.

**Acceptance criteria.**
- Each experiment is reproducible from the committed config + prompts.
- Cross-linked from the README.

---

## 14. Cross-session agent memory

**Labels:** `enhancement`, `research`

**Why.** Interesting research direction: agents that "remember" prior councils develop richer perspectives over time. Also a useful product feature for iterating on a long-running plan.

**Proposed approach.**
- Opt-in SQLite store (`data/memory.db`) per agent.
- Memory = a bounded list of summaries from past sessions, injected into the system prompt at call time.
- UI surface: per-agent "Memory" panel where you can view and prune entries.

**Acceptance criteria.**
- Memory is opt-in per agent (default off).
- Memory contents are included in the transcript export for reproducibility.
- Privacy: memory lives locally, never leaves the user's machine.
