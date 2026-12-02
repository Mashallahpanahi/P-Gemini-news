import { useState, useRef, useEffect } from "react";
import Job from "./components/Job";
import type { JobNote } from "./components/Job";

const API_KEY = import.meta.env.VITE_GROQ_API_KEY;
const MODEL = "openai/gpt-oss-120b";
const API_URL = "https://api.groq.com/openai/v1/chat/completions";

async function askAI(prompt: string): Promise<string> {
  if (!API_KEY) {
    throw new Error("Groq API key is missing. Add VITE_GROQ_API_KEY to .env");
  }

  const body = JSON.stringify({
    model: MODEL,
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
    tools: [{ type: "browser_search" }],
    tool_choice: "required",
  });

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body,
      });

      const data = await response.json();

      if (response.ok) {
        const answer = data?.choices?.[0]?.message?.content;
        if (!answer) throw new Error("Groq returned an empty response.");
        return answer;
      }

      const msg = data?.error?.message || `HTTP ${response.status}`;

      if ([401, 402, 403].includes(response.status)) {
        throw new Error(`Groq auth error: ${msg}`);
      }

      if (attempt === 3) {
        throw new Error(`Groq unavailable: ${msg}`);
      }

      await new Promise((r) => setTimeout(r, 2000 * attempt));
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  throw new Error("Failed after 3 attempts");
}

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export default function App() {
  // --- State for Job Tracker ---
  const [aiResponses, setAiResponses] = useState<
    Record<string, { text: string; loading: boolean }>
  >({});

  const handleSendToAI = async (job: JobNote) => {
    const date = new Date().toLocaleDateString();
    const prompt = `Date: ${date}\nJob Title: ${job.title}\nDetails: ${job.content}\n\nPlease help me find a new job based on this. Search the web for current openings.`;

    setAiResponses((prev) => ({
      ...prev,
      [job.id]: { text: "", loading: true },
    }));

    try {
      const answer = await askAI(prompt);
      setAiResponses((prev) => ({
        ...prev,
        [job.id]: { text: answer, loading: false },
      }));
    } catch (error) {
      setAiResponses((prev) => ({
        ...prev,
        [job.id]: {
          text: error instanceof Error ? error.message : "An error occurred.",
          loading: false,
        },
      }));
    }
  };

  // --- State for the Chat Input ---
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, error]);

  async function handleSendMessage() {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setError("");

    const updated: ChatMessage[] = [...messages, { role: "user", text }];
    setMessages(updated);
    setLoading(true);

    try {
      const answer = await askAI(text);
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
      handleSendMessage();
    }
  }

  return (
    <div className="min-h-screen  flex flex-col font-sans">
      <header className="bg-white shadow p-5 mb-6">
        <h1 className="text-2xl font-bold text-blue-600 text-center">
          Job Tracker + AI Chat
        </h1>
        <p className="text-center text-sm text-gray-500 mt-1">
          Manage your notes or ask the AI directly below
        </p>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto p-5 flex flex-col gap-10">
        {/* --- JOB TRACKER SECTION --- */}
        <section>
          <h2 className="text-lg font-bold text-gray-800 mb-4 border-b pb-2">
            My Notes
          </h2>
          <Job onSendToAI={handleSendToAI} aiResponses={aiResponses} />
        </section>

        {/* --- DIRECT CHAT SECTION --- */}
        <section className="flex flex-col flex-1">
          <h2 className="text-lg font-bold text-gray-800 mb-4 border-b pb-2">
            Direct AI Chat
          </h2>

          {/* Chat History */}
          <div className="flex-1 overflow-y-auto space-y-3 min-h-[200px] max-h-[40vh] mb-4 pr-1">
            {messages.length === 0 && !loading && (
              <p className="text-center text-sm text-gray-400 mt-4">
                Type a message below to search the web directly...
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
                  Searching the web...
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

          {/* Chat Input Box */}
          <div className="flex items-end gap-2 bg-white border rounded-2xl p-2 shadow-sm sticky bottom-4">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message... (Shift+Enter for new line)"
              rows={1}
              className="flex-1 resize-none px-3 py-2 text-sm outline-none max-h-40"
              disabled={loading}
            />
            <button
              onClick={handleSendMessage}
              disabled={loading || !input.trim()}
              className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 disabled:bg-gray-400 transition"
            >
              Send
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
