
import { useState, useRef, useEffect } from "react";

interface Message {
  role: "user" | "model";
  text: string;
}

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const MODEL = "gemini-3.5-flash-lite";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

async function askGemini(messages: Message[]): Promise<string> {
  if (!API_KEY) {
    throw new Error(
      "Gemini API key is missing. Add VITE_GEMINI_API_KEY to .env and restart the dev server.",
    );
  }

  const body = JSON.stringify({
    contents: messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    generationConfig: {
      thinkingConfig: { thinkingLevel: "low" },
    },
  });

  for (let attempt = 1; attempt <= 3; attempt++) {
    let response: Response;
    try {
      response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": API_KEY,
        },
        body,
      });
    } catch (err) {
      if (attempt === 3)
        throw new Error(
          err instanceof Error
            ? `Network error: ${err.message}`
            : "Network error.",
        );
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }

    const data = await response.json().catch(() => null);

    if (response.ok) {
      const answer = data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || "")
        .join("");
      if (!answer) {
        const reason =
          data?.candidates?.[0]?.finishReason ||
          data?.promptFeedback?.blockReason ||
          "unknown";
        throw new Error(`Empty response (reason: ${reason}).`);
      }
      return answer;
    }

    const msg =
      data?.error?.message || `HTTP ${response.status} ${response.statusText}`;
    const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);

    if (!retryable) {
      if ([400, 401, 403].includes(response.status))
        throw new Error(`Auth/request error (${response.status}): ${msg}`);
      if (response.status === 404)
        throw new Error(`Model "${MODEL}" not available: ${msg}`);
      throw new Error(`Gemini error (${response.status}): ${msg}`);
    }

    if (attempt === 3) throw new Error(`Gemini unavailable: ${msg}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  throw new Error("No response after 3 attempts.");
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setError("");

    // Build the conversation: previous history + the new user message
    const updated: Message[] = [...messages, { role: "user", text }];
    setMessages(updated);
    setLoading(true);

    try {
      const answer = await askGemini(updated);
      setMessages([...updated, { role: "model", text: answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-white shadow p-5">
        <h1 className="text-2xl font-bold text-blue-600 text-center">
          Gemini Chat
        </h1>
        <p className="text-center text-sm text-gray-500 mt-1">
          Type a message, press Enter to send (Shift+Enter for new line)
        </p>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto p-5 flex flex-col gap-4">
        {/* Chat history */}
        <div className="flex-1 overflow-y-auto space-y-3 min-h-[300px] max-h-[60vh] pr-1">
          {messages.length === 0 && !loading && (
            <p className="text-center text-sm text-gray-400 mt-10">
              Start the conversation below…
            </p>
          )}

          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${
                m.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[80%] px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words ${
                  m.role === "user"
                    ? "bg-blue-600 text-white rounded-br-sm"
                    : "bg-white text-gray-800 border rounded-bl-sm"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border px-4 py-2 rounded-2xl rounded-bl-sm text-sm text-gray-500">
                Gemini is thinking…
              </div>
            </div>
          )}

          {error && (
            <div className="flex justify-start">
              <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-2 rounded-2xl text-sm">
                Error: {error}
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div className="flex items-end gap-2 bg-white border rounded-2xl p-2 shadow-sm">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your message…"
            rows={1}
            className="flex-1 resize-none px-3 py-2 text-sm outline-none max-h-40"
            disabled={loading}
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 disabled:bg-gray-400 transition"
          >
            Send
          </button>
        </div>
      </main>
    </div>
  );
}
