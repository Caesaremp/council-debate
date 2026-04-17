import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import agents from "@/config/agents";

export const maxDuration = 120;

interface ChatMessage {
  name: string;
  role: string;
  content: string;
}

export async function POST(req: NextRequest) {
  const { agentId, messages } = (await req.json()) as {
    agentId: string;
    messages: ChatMessage[];
  };

  const agent = agents.find((a) => a.id === agentId);
  if (!agent) {
    return new Response(JSON.stringify({ error: `Agente "${agentId}" non trovato.` }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Build the conversation history as a single block
  const history = messages
    .map((m) => `[${m.name} - ${m.role}]:\n${m.content}`)
    .join("\n\n---\n\n");

  const userPrompt = `Ecco la conversazione del consiglio finora:\n\n${history}\n\n---\n\nOra è il tuo turno. Rispondi come ${agent.name}.`;

  // Check API keys
  const keyMap: Record<string, string> = {
    anthropic: "ANTHROPIC_API_KEY",
    openai: "OPENAI_API_KEY",
    gemini: "GEMINI_API_KEY",
  };
  const envVar = keyMap[agent.provider];
  const apiKey = process.env[envVar];
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error: `API key per ${agent.provider} non configurata. Aggiungi ${envVar} a .env.local`,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    if (agent.provider === "anthropic") {
      return await streamAnthropic(apiKey, agent.model, agent.system, userPrompt);
    } else if (agent.provider === "openai") {
      return await streamOpenAI(apiKey, agent.model, agent.system, userPrompt);
    } else {
      return await streamGemini(apiKey, agent.model, agent.system, userPrompt);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Errore sconosciuto";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

// --- Anthropic streaming ---
async function streamAnthropic(
  apiKey: string,
  model: string,
  system: string,
  userPrompt: string
) {
  const client = new Anthropic({ apiKey });

  const stream = client.messages.stream({
    model,
    max_tokens: 4096,
    system,
    messages: [{ role: "user", content: userPrompt }],
  });

  const encoder = new TextEncoder();
  let closed = false;
  const readable = new ReadableStream({
    start(controller) {
      function send(data: string) {
        if (!closed) controller.enqueue(encoder.encode(data));
      }
      function done() {
        if (!closed) { closed = true; controller.close(); }
      }
      stream.on("text", (text) => {
        send(`data: ${JSON.stringify({ text })}\n\n`);
      });
      stream.on("error", (err) => {
        const msg = err instanceof Error ? err.message : "Errore streaming Anthropic";
        send(`data: ${JSON.stringify({ error: msg })}\n\n`);
        done();
      });
      stream.on("end", () => {
        send("data: [DONE]\n\n");
        done();
      });
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// --- OpenAI streaming ---
async function streamOpenAI(
  apiKey: string,
  model: string,
  system: string,
  userPrompt: string
) {
  const client = new OpenAI({ apiKey });

  const stream = await client.chat.completions.create({
    model,
    stream: true,
    messages: [
      { role: "system", content: system },
      { role: "user", content: userPrompt },
    ],
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content;
          if (text) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
            );
          }
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Errore streaming OpenAI";
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`)
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// --- Gemini streaming ---
async function streamGemini(
  apiKey: string,
  model: string,
  system: string,
  userPrompt: string
) {
  const genAI = new GoogleGenerativeAI(apiKey);
  const genModel = genAI.getGenerativeModel({
    model,
    systemInstruction: system,
  });

  const result = await genModel.generateContentStream(userPrompt);

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of result.stream) {
          const text = chunk.text();
          if (text) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
            );
          }
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Errore streaming Gemini";
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`)
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
