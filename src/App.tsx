import { useState, useRef, useEffect } from "react";

interface Message {
  role: "user" | "assistant";
  text: string;
}

const API_KEY = import.meta.env.VITE_GROQ_API_KEY;
const MODEL = "openai/gpt-oss-120b";
const API_URL = "https://api.groq.com/openai/v1/chat/completions";

async function askAI(messages: Message[]): Promise<string> {
  if (!API_KEY) {
    throw new Error(
      "Groq API key is missing. Add VITE_GROQ_API_KEY to .env and restart the dev server.",
    );
  }

  const body = JSON.stringify({
    model: MODEL,
    messages: messages.map((m) => ({
      role: m.role,
      content: m.text,
    })),
    temperature: 0.7,
    tools: [{ type: "browser_search" }],
    tool_choice: "required",
  });

  for (let attempt = 1; attempt <= 3; attempt++) {
    let response: Response;

    try {
      response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body,
      });
    } catch (err) {
      if (attempt === 3) {
        throw new Error(
          err instanceof Error
            ? `Network error: ${err.message}`
            : "Network error.",
        );
      }
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }

    const data = await response.json().catch(() => null);

    if (response.ok) {
      const answer = data?.choices?.[0]?.message?.content;
      if (!answer) {
        throw new Error("Groq returned an empty response.");
      }
      return answer;
    }

    const errObj = data?.error;
    const code = errObj?.code as string | undefined;
    const type = errObj?.type as string | undefined;
    const msg =
      errObj?.message || `HTTP ${response.status} ${response.statusText}`;

    if (
      response.status === 401 ||
      response.status === 402 ||
      response.status === 403 ||
      code === "invalid_api_key" ||
      type === "invalid_request_error"
    ) {
      throw new Error(
        `Groq auth/permission error (${response.status}): ${msg}`,
      );
    }

    const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);
    if (!retryable) {
      throw new Error(`Groq error (${response.status}): ${msg}`);
    }

    if (attempt === 3) {
      throw new Error(
        `Groq is unavailable or rate-limited: ${msg}. Free tier: ~30 req/min, 1,000 req/day.`,
      );
    }

    const retryAfter = response.headers.get("retry-after");
    const waitMs = retryAfter
      ? parseInt(retryAfter, 10) * 1000
      : 2000 * attempt;

    await new Promise((r) => setTimeout(r, waitMs));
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
  }, [messages, loading, error]);

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setError("");

    const updated: Message[] = [...messages, { role: "user", text }];
    setMessages(updated);
    setLoading(true);

    try {
      const answer = await askAI(updated);
      setMessages([...updated, { role: "assistant", text: answer }]);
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
          Groq Chat + Web Search
        </h1>
        <p className="text-center text-sm text-gray-500 mt-1">
          Searches the web before answering recent questions
        </p>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto p-5 flex flex-col gap-4">
        <div className="flex-1 overflow-y-auto space-y-3 min-h-[300px] max-h-[60vh] pr-1">
          {messages.length === 0 && !loading && (
            <p className="text-center text-sm text-gray-400 mt-10">
              Ask about current prices, news, or anything recent…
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
                Searching the web and thinking…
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

        <div className="flex items-end gap-2 bg-white border rounded-2xl p-2 shadow-sm">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask something recent…"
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
