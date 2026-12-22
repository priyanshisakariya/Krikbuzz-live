import { useCallback, useEffect, useState } from "react";
import { FiMessageSquare } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import { useMatchSocket } from "../hooks/useMatchSocket";
import ChatPanel from "../components/ChatPanel";
import ConnectionBadge from "../components/ConnectionBadge";
import LoadingState from "../components/LoadingState";

const FanChatPage = () => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get("/matches/demo/chat")
      .then((res) => {
        if (active) setMessages(res.data.messages || []);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, "Failed to load chat history."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleMessage = useCallback((msg) => {
    setMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-100);
    });
  }, []);

  const { connectionStatus } = useMatchSocket({
    matchId: "demo",
    enabled: !loading,
    onChat: handleMessage,
  });

  if (loading) return <LoadingState message="Loading live fan chat..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FiMessageSquare aria-hidden="true" /> Live Fan Chat
          </h1>
          <p className="page-subtitle">
            Moderated in real time before broadcast. Rate limited to 5 messages per 10 seconds.
          </p>
        </div>
        <ConnectionBadge status={connectionStatus} />
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      <ChatPanel matchId="demo" messages={messages} onMessageSent={handleMessage} />
    </div>
  );
};

export default FanChatPage;
