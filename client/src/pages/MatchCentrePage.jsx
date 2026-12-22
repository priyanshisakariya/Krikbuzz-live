import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { FiRadio, FiCpu } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import { useMatchSocket } from "../hooks/useMatchSocket";
import Scoreboard from "../components/Scoreboard";
import PredictionPanel from "../components/PredictionPanel";
import LeaderboardPanel from "../components/LeaderboardPanel";
import ChatPanel from "../components/ChatPanel";
import AskMatchPanel from "../components/AskMatchPanel";
import LoadingState from "../components/LoadingState";
import { formatBallLabel, getBallPillClass } from "../utils/cricket";

const MatchCentrePage = () => {
  const { id = "demo" } = useParams();
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [initialSeq, setInitialSeq] = useState(0);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await api.get(`/matches/${id}/leaderboard`);
      setLeaderboard(res.data.leaderboard || []);
    } catch {
      // Keep calm on transient refresh failure
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      setError("");
      try {
        const [matchRes, ballsRes, lbRes, chatRes] = await Promise.all([
          api.get(`/matches/${id}`),
          api.get(`/matches/${id}/balls?since=0`),
          api.get(`/matches/${id}/leaderboard`),
          api.get(`/matches/${id}/chat`),
        ]);
        if (!active) return;

        const loadedBalls = ballsRes.data.balls || [];
        const newestFirst = [...loadedBalls].sort((a, b) => b.seq - a.seq);
        const maxSeq = newestFirst[0]?.seq || 0;

        setMatch(matchRes.data.match);
        setBalls(newestFirst);
        setInitialSeq(maxSeq);
        setLeaderboard(lbRes.data.leaderboard || []);
        setMessages(chatRes.data.messages || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, "Unable to load match centre."));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, [id]);

  const handleBall = useCallback((ball) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      return [ball, ...prev].slice(0, 120);
    });
  }, []);

  const handleCommentary = useCallback((event) => {
    setBalls((prev) =>
      prev.map((b) =>
        b.seq === event.seq
          ? {
              ...b,
              commentary: event.commentary,
              commentarySource: event.commentarySource,
            }
          : b
      )
    );
  }, []);

  const handleChat = useCallback((message) => {
    setMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) return prev;
      return [...prev, message].slice(-80);
    });
  }, []);

  const { connectionStatus } = useMatchSocket({
    matchId: id,
    initialSeq,
    enabled: !loading && !error,
    onBall: handleBall,
    onCommentary: handleCommentary,
    onMatch: setMatch,
    onChat: handleChat,
    onLeaderboard: setLeaderboard,
  });

  if (loading) return <LoadingState message="Connecting to live match centre..." />;

  if (error) {
    return (
      <div className="alert alert-error" role="alert">
        {error}
      </div>
    );
  }

  return (
    <div>
      <Scoreboard match={match} recentBalls={balls} connectionStatus={connectionStatus} />

      <div className="match-centre-grid">
        <div className="form-stack">
          <section className="card" aria-label="Ball by ball commentary">
            <div className="flex-between mb-2">
              <h2 className="card-title" style={{ margin: 0 }}>
                <FiRadio aria-hidden="true" /> Ball-by-Ball Commentary
              </h2>
              <span className="badge badge-muted">{balls.length} deliveries</span>
            </div>

            {balls.length === 0 ? (
              <div className="state-box">
                <p>Waiting for the first delivery from the live simulator...</p>
              </div>
            ) : (
              <div className="timeline">
                {balls.map((b) => (
                  <article key={b.seq} className="commentary-item">
                    <div>
                      <span className={getBallPillClass(b)}>{formatBallLabel(b)}</span>
                      <div className="commentary-over">{b.overDisplay}</div>
                    </div>
                    <div>
                      <div className="flex-between">
                        <span style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                          {b.bowler} to {b.batsman}
                        </span>
                        <span className="flex-row" style={{ gap: "0.35rem" }}>
                          {b.commentarySource === "ai" && (
                            <span className="badge badge-info" style={{ fontSize: "0.66rem", padding: "0.14rem 0.45rem" }}>
                              <FiCpu aria-hidden="true" /> AI
                            </span>
                          )}
                          <span className="mono muted small">#{b.seq}</span>
                        </span>
                      </div>
                      <p className="commentary-text">{b.commentary}</p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <AskMatchPanel matchId={id} />
        </div>

        <div className="form-stack">
          <PredictionPanel match={match} matchId={id} onSubmitted={loadLeaderboard} />
          <LeaderboardPanel rows={leaderboard} />
          <ChatPanel matchId={id} messages={messages} onMessageSent={handleChat} />
        </div>
      </div>
    </div>
  );
};

export default MatchCentrePage;
