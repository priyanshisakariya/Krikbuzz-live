import { useState } from "react";
import { FiCpu, FiSend, FiDatabase } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";

const SAMPLE_QUESTIONS = [
  "Who is the top scorer?",
  "What is the current run rate?",
  "How many wickets have fallen?",
  "How many boundaries have been hit?",
  "What happened in the previous over?",
  "How many extras have been conceded?",
];

const AskMatchPanel = ({ matchId = "demo" }) => {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);

  const submitQuestion = async (rawQuestion) => {
    const q = rawQuestion.trim();
    if (!q) return;

    setLoading(true);
    setError("");
    try {
      const res = await api.post(`/matches/${matchId}/ask`, { question: q });
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: q,
          answer: res.data.answer,
          source: res.data.source,
          snapshot: res.data.matchSnapshot,
        },
        ...prev,
      ]);
      setQuestion("");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not fetch answer from Ask the Match."));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <section className="card" aria-label="Ask the Match AI Assistant">
      <div className="flex-between mb-1">
        <h3 className="card-title" style={{ margin: 0 }}>
          <FiCpu aria-hidden="true" /> Ask the Match
        </h3>
        <span className="badge badge-info">
          <FiDatabase aria-hidden="true" /> Grounded in DB Data
        </span>
      </div>

      <p className="muted small" style={{ marginTop: 0 }}>
        Answers are derived strictly from verified ball-by-ball database records. Out-of-scope questions are refused instead of hallucinated.
      </p>

      <div className="chip-row mb-2" aria-label="Sample questions">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip-btn"
            disabled={loading}
            onClick={() => submitQuestion(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <form className="chat-form" style={{ marginTop: 0 }} onSubmit={handleSubmit}>
        <input
          type="text"
          className="input"
          placeholder="Ask about score, top scorer, wickets, extras..."
          aria-label="Ask the match question"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={loading}
        />
        <button type="submit" className="btn btn-primary" disabled={loading || !question.trim()}>
          <FiSend aria-hidden="true" />
          <span>{loading ? "Thinking..." : "Ask"}</span>
        </button>
      </form>

      {error && (
        <div className="alert alert-error mt-1" style={{ marginBottom: 0 }} role="alert">
          {error}
        </div>
      )}

      <div className="form-stack mt-2">
        {history.map((item) => (
          <article key={item.id} className="card-subtle">
            <div className="flex-between mb-1">
              <strong style={{ fontSize: "0.9rem" }}>{item.question}</strong>
              <span className="badge badge-muted">{item.source}</span>
            </div>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem" }}>
              {item.answer}
            </p>
            {item.snapshot && (
              <div className="muted mono small mt-1">
                Snapshot: {item.snapshot.battingTeam} {item.snapshot.totalRuns}/{item.snapshot.wickets} ({item.snapshot.overs} ov, RR {item.snapshot.runRate})
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};

export default AskMatchPanel;
