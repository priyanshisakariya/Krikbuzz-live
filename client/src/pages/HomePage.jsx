import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiActivity, FiTarget, FiBarChart2, FiCpu, FiArrowRight } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import LoadingState from "../components/LoadingState";
import { getTeamShort } from "../utils/cricket";

const HomePage = () => {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.get("/matches");
        if (active) {
          setMatches(res.data.matches || []);
          setError("");
        }
      } catch (err) {
        if (active) setError(extractErrorMessage(err, "Unable to load live matches."));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const poll = setInterval(load, 6000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, []);

  return (
    <div>
      <section className="hero">
        <span className="badge badge-live">
          <span className="live-dot" aria-hidden="true" /> Real-Time Match Centre with AI
        </span>
        <h1>Every Ball. Live. Grounded in AI.</h1>
        <p>
          Follow the continuously running demo match with sub-second WebSocket updates,
          missed-ball replay, over predictions, a live fan leaderboard, AI-moderated chat,
          and database-grounded match Q&amp;A.
        </p>
        <div className="flex-row mt-2">
          <Link to="/match/demo" className="btn btn-primary">
            <FiActivity aria-hidden="true" /> Open Match Centre <FiArrowRight aria-hidden="true" />
          </Link>
          <Link to="/predictions" className="btn btn-secondary">
            <FiTarget aria-hidden="true" /> Predict Next Over
          </Link>
          <Link to="/leaderboard" className="btn btn-secondary">
            <FiBarChart2 aria-hidden="true" /> Leaderboard
          </Link>
        </div>
      </section>

      <div className="page-header">
        <div>
          <h2 className="page-title" style={{ fontSize: "1.35rem" }}>
            Live Matches
          </h2>
          <p className="page-subtitle">Scores refresh directly from MongoDB and the live simulator.</p>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Fetching live matches..." />
      ) : error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : matches.length === 0 ? (
        <div className="card state-box">
          <p>No live matches available right now.</p>
        </div>
      ) : (
        <div className="grid-2">
          {matches.map((m) => (
            <article key={m.matchId} className="card">
              <div className="flex-between mb-2">
                <span className={`badge ${m.status === "live" ? "badge-live" : "badge-info"}`}>
                  <span className="live-dot" aria-hidden="true" /> {m.status}
                </span>
                <span className="mono small muted">
                  {m.format} • {m.totalOvers} ov • ID: {m.matchId}
                </span>
              </div>

              <div className="flex-between mb-1">
                <div className="team-chip">
                  <span className="team-logo" aria-hidden="true">
                    {getTeamShort(m, m.battingTeam)}
                  </span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{m.battingTeam}</div>
                    <div className="small muted">vs {m.bowlingTeam}</div>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ fontSize: "1.6rem", fontWeight: 800 }}>
                    {m.totalRuns}/{m.wickets}
                  </div>
                  <div className="mono small muted">
                    {m.overs} ov • RR {Number(m.runRate || 0).toFixed(2)}
                  </div>
                </div>
              </div>

              {m.result && (
                <div className="alert alert-success mt-1" style={{ marginBottom: 0 }}>
                  {m.result}
                </div>
              )}

              <div className="flex-row mt-2">
                <Link to={`/match/${m.matchId}`} className="btn btn-primary btn-sm">
                  View Match Centre
                </Link>
                <Link to="/predictions" className="btn btn-secondary btn-sm">
                  Predictions
                </Link>
                <Link to="/ask" className="btn btn-secondary btn-sm">
                  <FiCpu aria-hidden="true" /> Ask AI
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default HomePage;
