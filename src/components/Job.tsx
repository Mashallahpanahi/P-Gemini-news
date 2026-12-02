import { useState } from "react";

export interface JobNote {
  id: string;
  title: string;
  content: string;
}

// Initial hardcoded data
const INITIAL_JOBS: JobNote[] = [
  {
    id: "1",
    title: "computer science",
    content:
      "search all side of internal and external jobs and find job to be relevant to computer and be new current day only and send me the link of that side i can visit it",
  },
];

interface JobProps {
  onSendToAI: (job: JobNote) => void;
  aiResponses: Record<string, { text: string; loading: boolean }>;
}

export default function Job({ onSendToAI, aiResponses }: JobProps) {
  const [jobs, setJobs] = useState<JobNote[]>(INITIAL_JOBS);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;

    const newJob: JobNote = {
      id: Date.now().toString(),
      title: newTitle,
      content: newContent,
    };

    setJobs([...jobs, newJob]);
    setNewTitle("");
    setNewContent("");
  };

  return (
    <div className="w-full max-w-3xl mx-auto p-4 space-y-4">
      {/* List of Jobs */}
      {jobs.map((job) => {
        const aiState = aiResponses[job.id];

        return (
          <div
            key={job.id}
            className="bg-white border rounded-xl p-4 shadow-sm flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">{job.title}</h3>
                <p className="text-sm text-gray-500 mt-1">{job.content}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onSendToAI(job)}
                  disabled={aiState?.loading}
                  className="px-3 py-1.5 text-sm font-medium text-green-600 hover:bg-green-50 rounded-lg transition disabled:opacity-50"
                >
                  {aiState?.loading ? "Searching..." : "Send to AI"}
                </button>
              </div>
            </div>

            {/* AI Result Box (Only shows if there is a response or loading state) */}
            {(aiState?.loading || aiState?.text) && (
              <div className="mt-2 p-3 bg-blue-50 border border-blue-100 rounded-lg text-sm text-gray-800 whitespace-pre-wrap">
                {aiState.loading ? (
                  <span className="text-gray-500 animate-pulse">
                    Thinking and searching the web...
                  </span>
                ) : (
                  aiState.text
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
