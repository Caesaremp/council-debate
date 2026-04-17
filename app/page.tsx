"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import agents from "@/config/agents";

interface Message {
  name: string;
  role: string;
  content: string;
  color: string;
  agentId?: string; // undefined for user messages
}

export default function Home() {
  const [started, setStarted] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [nextAgentIndex, setNextAgentIndex] = useState(0);
  const [userInput, setUserInput] = useState("");
  const threadEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    const el = threadEndRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  async function callAgent(agentId: string, currentMessages: Message[]) {
    setLoading(true);
    setError("");

    const agent = agents.find((a) => a.id === agentId)!;

    // Add placeholder message
    const placeholder: Message = {
      name: agent.name,
      role: agent.system.split("\n")[0].replace(/^Sei /, ""),
      content: "",
      color: agent.color,
      agentId: agent.id,
    };
    const newMessages = [...currentMessages, placeholder];
    setMessages(newMessages);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          messages: currentMessages.map((m) => ({
            name: m.name,
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || `Errore HTTP ${res.status}`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") break;
            try {
              const parsed = JSON.parse(data);
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              if (parsed.text) {
                accumulated += parsed.text;
                setMessages((prev) => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    ...updated[updated.length - 1],
                    content: accumulated,
                  };
                  return updated;
                });
              }
            } catch {
              // skip malformed chunks
            }
          }
        }
      }

      // Advance round-robin
      const currentIdx = agents.findIndex((a) => a.id === agentId);
      setNextAgentIndex((currentIdx + 1) % agents.length);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Errore sconosciuto";
      setError(message);
      // Remove placeholder on error
      setMessages(currentMessages);
    } finally {
      setLoading(false);
    }
  }

  function handleStart() {
    if (!input.trim()) return;
    const userMessage: Message = {
      name: "Utente",
      role: "Obiettivo / Piano",
      content: input.trim(),
      color: "#666",
    };
    const msgs = [userMessage];
    setMessages(msgs);
    setStarted(true);
    setNextAgentIndex(0);
    // Auto-call first agent
    callAgent(agents[0].id, msgs);
  }

  function handleNextTurn() {
    callAgent(agents[nextAgentIndex].id, messages);
  }

  function handleAgentClick(agentId: string) {
    callAgent(agentId, messages);
  }

  function handleUserMessage() {
    if (!userInput.trim() || loading) return;
    const msg: Message = {
      name: "Utente",
      role: "Intervento",
      content: userInput.trim(),
      color: "#666",
    };
    setMessages((prev) => [...prev, msg]);
    setUserInput("");
  }

  function handleDownload() {
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19);

    // --- Header ---
    let md = `# Council Debate — Report\n\n`;
    md += `**Data:** ${now.toLocaleString("it-IT")}\n`;
    md += `**Messaggi:** ${messages.length}\n\n`;

    // --- Helper: find agent for a message (by agentId or fallback by name) ---
    function findAgent(msg: Message) {
      if (msg.agentId) return agents.find((a) => a.id === msg.agentId) || null;
      return agents.find((a) => a.name === msg.name) || null;
    }

    // --- Agents summary ---
    md += `---\n\n## Agenti partecipanti\n\n`;
    const seen = new Set<string>();
    for (const msg of messages) {
      const agent = findAgent(msg);
      if (!agent || seen.has(agent.id)) continue;
      seen.add(agent.id);
      md += `### ${agent.name}\n\n`;
      md += `- **ID:** \`${agent.id}\`\n`;
      md += `- **Provider:** ${agent.provider}\n`;
      md += `- **Modello:** \`${agent.model}\`\n`;
      md += `- **System prompt:**\n\n`;
      md += `\`\`\`\n${agent.system}\n\`\`\`\n\n`;
    }

    // --- Thread ---
    md += `---\n\n## Conversazione\n\n`;
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const agent = findAgent(msg);
      const model = agent ? `${agent.provider}/${agent.model}` : "—";
      md += `### ${i + 1}. ${msg.name} _(${msg.role})_\n\n`;
      if (agent) md += `> Modello: \`${model}\`\n\n`;
      md += `${msg.content}\n\n---\n\n`;
    }

    // --- Download ---
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `council-debate-${timestamp}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleReset() {
    setStarted(false);
    setInput("");
    setMessages([]);
    setError("");
    setNextAgentIndex(0);
    setUserInput("");
  }

  return (
    <div className="container">
      <h1>Council Debate</h1>
      <p className="subtitle">Dibattito tra agenti AI per revisionare e migliorare un piano</p>

      {!started ? (
        <div className="setup">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Inserisci il tuo obiettivo o incolla un piano da revisionare..."
            rows={12}
          />
          <button
            className="btn-primary"
            onClick={handleStart}
            disabled={!input.trim()}
          >
            Inizia
          </button>
        </div>
      ) : (
        <>
          <div className="thread-wrapper" ref={threadEndRef}>
            <div className="thread">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className="message"
                  style={{ borderLeftColor: msg.color }}
                >
                  <div className="message-header">
                    <span className="message-name">{msg.name}</span>
                    <span className="message-role">({msg.role})</span>
                  </div>
                  <div className="message-body">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bottom-bar">
            {loading && (
              <div className="loading">
                <span className="loading-dot" />
                <span className="loading-dot" />
                <span className="loading-dot" />
                <span style={{ marginLeft: "0.3rem" }}>
                  {messages.length > 0 ? messages[messages.length - 1].name : "Agente"} sta scrivendo...
                </span>
              </div>
            )}

            {error && <div className="error">{error}</div>}

            <div className="controls">
            <button
              className="btn btn-next"
              onClick={handleNextTurn}
              disabled={loading}
            >
              Prossimo: {agents[nextAgentIndex].name}
            </button>

            {agents.map((agent) => (
              <button
                key={agent.id}
                className="btn btn-agent"
                style={{ borderLeftColor: agent.color }}
                onClick={() => handleAgentClick(agent.id)}
                disabled={loading}
              >
                {agent.name}
              </button>
            ))}

            <button
              className="btn btn-download"
              onClick={handleDownload}
              disabled={loading || messages.length < 2}
            >
              Scarica report
            </button>

            <button className="btn btn-reset" onClick={handleReset} disabled={loading}>
              Nuova sessione
            </button>
          </div>

            <div className="user-input">
              <input
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleUserMessage()}
                placeholder="Inserisci un messaggio come Utente..."
                disabled={loading}
              />
              <button
                className="btn"
                onClick={handleUserMessage}
                disabled={loading || !userInput.trim()}
              >
                Invia
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
