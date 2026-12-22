import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FiMessageSquare, FiSend, FiShield } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { formatTime } from "../utils/cricket";

const ChatPanel = ({ matchId = "demo", messages = [], onMessageSent }) => {
  const { user, isAuthenticated } = useAuth();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;

    setSending(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await api.post(`/matches/${matchId}/chat`, { text: cleaned });
      setText("");
      onMessageSent?.(res.data.message);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 422) {
        setFeedback({
          type: "error",
          text: `Blocked by moderation: ${extractErrorMessage(err, "Inappropriate content.")}`,
        });
      } else if (status === 429) {
        setFeedback({
          type: "warn",
          text: extractErrorMessage(err, "Rate limit reached (max 5 messages per 10 seconds)."),
        });
      } else {
        setFeedback({
          type: "error",
          text: extractErrorMessage(err, "Could not send message."),
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="card" aria-label="Live fan chat">
      <div className="flex-between mb-1">
        <h3 className="card-title" style={{ margin: 0 }}>
          <FiMessageSquare aria-hidden="true" /> Live Fan Chat
        </h3>
        <span className="badge badge-info">
          <FiShield aria-hidden="true" /> AI Moderated • 5/10s
        </span>
      </div>

      <div className="chat-box" role="log" aria-live="polite" aria-label="Chat messages">
        {messages.length === 0 ? (
          <div className="state-box" style={{ padding: "1.5rem 0.5rem" }}>
            <p className="small">No messages yet. Start the match conversation!</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`chat-msg ${user?.id && msg.userId === user.id ? "chat-msg-self" : ""}`}
            >
              <div className="chat-meta">
                <span className="chat-author">
                  {msg.userName}{" "}
                  {msg.userRole === "admin" && (
                    <span className="badge badge-live" style={{ marginLeft: 4, padding: "0.1rem 0.4rem", fontSize: "0.65rem" }}>
                      Admin
                    </span>
                  )}
                </span>
                <span className="mono">{formatTime(msg.createdAt)}</span>
              </div>
              <div>{msg.text}</div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {feedback.text && (
        <div
          className={`alert mt-1 ${feedback.type === "warn" ? "alert-warn" : "alert-error"}`}
          style={{ marginBottom: 0 }}
          role="alert"
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {isAuthenticated ? (
        <form className="chat-form" onSubmit={handleSend}>
          <input
            type="text"
            className="input"
            placeholder="Say something about the match..."
            aria-label="Chat message"
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={sending}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>
            <FiSend aria-hidden="true" />
            <span>{sending ? "..." : "Send"}</span>
          </button>
        </form>
      ) : (
        <div className="alert alert-info mt-1" style={{ marginBottom: 0 }}>
          <span>
            <Link to="/login" style={{ textDecoration: "underline", fontWeight: 700 }}>
              Login
            </Link>{" "}
            to join the live fan chat.
          </span>
        </div>
      )}
    </section>
  );
};

export default ChatPanel;
