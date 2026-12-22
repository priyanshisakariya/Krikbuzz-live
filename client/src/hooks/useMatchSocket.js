import { useEffect, useRef, useState } from "react";
import { getWsBaseUrl } from "../services/api";

const MAX_RECONNECT_DELAY_MS = 10000;

export const useMatchSocket = ({
  matchId = "demo",
  initialSeq = 0,
  enabled = true,
  onBall,
  onCommentary,
  onMatch,
  onChat,
  onLeaderboard,
}) => {
  const [status, setStatus] = useState("connecting");
  const lastSeqRef = useRef(initialSeq || 0);
  const handlersRef = useRef({
    onBall,
    onCommentary,
    onMatch,
    onChat,
    onLeaderboard,
  });

  useEffect(() => {
    handlersRef.current = {
      onBall,
      onCommentary,
      onMatch,
      onChat,
      onLeaderboard,
    };
  }, [onBall, onCommentary, onMatch, onChat, onLeaderboard]);

  useEffect(() => {
    if (typeof initialSeq === "number" && initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
    }
  }, [initialSeq]);

  useEffect(() => {
    if (!enabled || !matchId) return undefined;

    let ws = null;
    let reconnectTimer = null;
    let unmounted = false;
    let attempt = 0;

    const connect = () => {
      if (unmounted) return;
      setStatus(attempt === 0 ? "connecting" : "reconnecting");

      const base = getWsBaseUrl();
      const since = lastSeqRef.current;
      const url = `${base}?matchId=${encodeURIComponent(matchId)}&since=${encodeURIComponent(since)}`;

      ws = new WebSocket(url);

      ws.onopen = () => {
        attempt = 0;
        setStatus("connected");
      };

      ws.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        if (data.type === "ball" && data.ball) {
          if (typeof data.seq === "number" && data.seq <= lastSeqRef.current) {
            return;
          }
          if (typeof data.seq === "number") {
            lastSeqRef.current = data.seq;
          }
          handlersRef.current.onBall?.(data.ball, data);
        } else if (data.type === "commentary") {
          handlersRef.current.onCommentary?.(data);
        } else if (data.type === "match" && data.match) {
          handlersRef.current.onMatch?.(data.match);
        } else if (data.type === "chat" && data.message) {
          handlersRef.current.onChat?.(data.message);
        } else if (data.type === "leaderboard" && Array.isArray(data.leaderboard)) {
          handlersRef.current.onLeaderboard?.(data.leaderboard);
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus("disconnected");
        attempt += 1;
        const delay = Math.min(MAX_RECONNECT_DELAY_MS, 1000 * 2 ** (attempt - 1));
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [matchId, enabled]);

  return {
    connectionStatus: status,
    getLastSeq: () => lastSeqRef.current,
  };
};
