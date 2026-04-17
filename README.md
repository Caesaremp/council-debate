# Council Debate

> A minimal web lab for orchestrating turn-based debates between multi-provider AI agents.

Council Debate is a small Next.js app that lets you watch a configurable council of LLM agents review, critique and refine a plan you give them. Each agent has its own role, system prompt, provider and model, so a single session can mix Anthropic, OpenAI and Google models side by side. The app streams every reply live and exports a full Markdown transcript you can keep as a research artefact.

It is meant as both a useful tool and a **sandbox for experimentation** — agent-role ablations, prompt-format studies, provider comparisons, cost/quality trade-offs. Contributions that turn it into a more serious research instrument are very welcome; see the [Roadmap](docs/issues-to-publish.md).

## Features

- Multi-provider orchestration — Anthropic, OpenAI and Google Gemini in the same debate
- Per-agent system prompts, editable in a single file ([config/agents.ts](config/agents.ts))
- Round-robin turn advancement, manual agent selection, and user interjections mid-debate
- Live SSE streaming of each agent's reply
- Markdown transcript export with full agent configuration snapshot (reproducible research artefact)
- Works with any subset of providers — only the keys you configure are required

## Quickstart

Requirements: Node.js 18.17+ and npm (or pnpm / yarn / bun).

```bash
git clone <repo-url>
cd council-debate
npm install
cp .env.example .env.local      # fill in the keys for the providers you want to use
npm run dev                     # opens on http://localhost:3000
```

Paste a goal or a plan into the textarea, hit **Inizia**, and let the council take turns.

## Configuration

All agent behaviour lives in one file: [config/agents.ts](config/agents.ts). Each entry describes one seat at the council:

```ts
export interface Agent {
  id: string;       // unique internal id
  name: string;     // display name in the thread
  system: string;   // the system prompt that defines this agent's role
  provider: "anthropic" | "openai" | "gemini";
  model: string;    // exact model id from the provider's docs
  color: string;    // any valid CSS colour for the left-border accent
}
```

To add, remove, or re-assign an agent, just edit the array and save — no restart tricks required. You can have any number of agents; the UI adapts automatically.

API keys are read from `.env.local`:

```
ANTHROPIC_API_KEY=...
OPENAI_API_KEY=...
GEMINI_API_KEY=...
```

You only need the keys for the providers that appear in your `agents.ts`. Missing keys produce a clear error in the UI rather than crashing the server.

### Default agents

The shipped configuration is a three-seat council — Strategist (Anthropic), Critic (OpenAI), Implementer (Gemini) — picked so a fresh clone exercises every provider integration. Change freely.

## Architecture

```
Browser (app/page.tsx) ──► /api/chat ──► provider SDK ──► SSE stream back
```

The entire backend is a single route: [app/api/chat/route.ts](app/api/chat/route.ts). It accepts `{ agentId, messages }`, looks up the agent in `config/agents.ts`, and streams the provider's response back as Server-Sent Events. Adding a new provider is a matter of adding a streaming branch to that file and a new key mapping.

The client keeps all conversation state in React — there is no database, and nothing is persisted server-side. Sessions live only in the browser tab; use the transcript export to save them.

## Research / lab use

Council Debate is intentionally small — about 500 lines of application code — to stay hackable for experiments. A few angles worth exploring:

- **Role ablations.** Does removing the Critic measurably degrade the plan? Run the same input with and without it; blind-rate the outputs.
- **Provider comparisons.** Keep roles fixed, swap providers, compare transcripts.
- **Prompt format studies.** The whole history is serialised as a single flat message per turn (see `app/api/chat/route.ts`). Try alternative framings — structured JSON, compressed summaries, pairwise messages.
- **Cost vs. quality.** Log tokens per turn and compare outcomes at different price points.

Planned instrumentation (structured telemetry, A/B experiment mode, persistence, automated meta-evaluation) is tracked in [docs/issues-to-publish.md](docs/issues-to-publish.md).

## A note on language

The UI and the default agent system prompts are currently in **Italian**. English localisation is tracked in the roadmap and is a welcome first contribution.

## Contributing

Open an issue to discuss non-trivial changes, then send a PR. No CLA. Small fixes (typos, docs, additional model IDs, new provider adapters) can go straight to a PR.

## Disclaimers

This app calls paid third-party APIs. You are responsible for your own keys and the associated costs. This project is not affiliated with Anthropic, OpenAI or Google.

## License

[MIT](LICENSE).
