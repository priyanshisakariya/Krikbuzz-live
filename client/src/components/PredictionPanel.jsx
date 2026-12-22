import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiTarget, FiLock, FiCheckCircle } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";

const BUCKETS = [
  { id: "0-5", label: "Tight Over" },
  { id: "6-10", label: "Steady Over" },
  { id: "11+", label: "Big Over" },
];

const PredictionPanel = ({ match, matchId = "demo", onSubmitted }) => {
  const { isAuthenticated } = useAuth();
  const [selectedInnings, setSelectedInnings] = useState(1);
  const [selectedOver, setSelectedOver] = useState(2);
  const [bucket, setBucket] = useState("6-10");
  const [myPredictions, setMyPredictions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const currentOver = match ? Math.floor((match.legalBalls || 0) / 6) + 1 : 1;
  const maxOvers = match?.totalOvers || 6;

  useEffect(() => {
    if (!match) return;
    setSelectedInnings(match.innings);
    const nextOpenOver = Math.min(maxOvers, Math.floor((match.legalBalls || 0) / 6) + 2);
    setSelectedOver((prev) => {
      if (match.innings === selectedInnings && prev > currentOver && prev <= maxOvers) {
        return prev;
      }
      return nextOpenOver;
    });
  }, [match?.innings, match?.legalBalls, maxOvers]);

  const loadMyPredictions = useCallback(async () => {
    if (!isAuthenticated) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.get(`/matches/${matchId}/predictions/me`);
      setMyPredictions(res.data.predictions || []);
    } catch {
      // Keep UI calm on transient errors
    }
  }, [isAuthenticated, matchId]);

  useEffect(() => {
    loadMyPredictions();
  }, [loadMyPredictions, match?.currentSeq]);

  const isLocked =
    !match ||
    match.status === "completed" ||
    selectedInnings < match.innings ||
    (selectedInnings === match.innings && match.legalBalls >= (selectedOver - 1) * 6);

  const alreadyPredicted = myPredictions.some(
    (p) =>
      p.matchCycle === (match?.cycle || 1) &&
      p.innings === Number(selectedInnings) &&
      p.over === Number(selectedOver)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: "", text: "" });
    setSubmitting(true);
    try {
      await api.post(`/matches/${matchId}/predictions`, {
        innings: Number(selectedInnings),
        over: Number(selectedOver),
        bucket,
      });
      setMessage({
        type: "success",
        text: `Prediction locked in: Innings ${selectedInnings}, Over ${selectedOver} → ${bucket} runs.`,
      });
      await loadMyPredictions();
      onSubmitted?.();
    } catch (err) {
      setMessage({
        type: "error",
        text: extractErrorMessage(err, "Could not submit prediction."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card" aria-label="Over predictions">
      <div className="flex-between mb-1">
        <h3 className="card-title" style={{ margin: 0 }}>
          <FiTarget aria-hidden="true" /> Predict Next Over
        </h3>
        <span className="badge badge-info">10 pts exact • 3 pts adjacent</span>
      </div>

      {!isAuthenticated ? (
        <div className="alert alert-info mt-1" style={{ marginBottom: 0 }}>
          <span>
            <Link to="/login" style={{ textDecoration: "underline", fontWeight: 700 }}>
              Login
            </Link>{" "}
            or{" "}
            <Link to="/signup" style={{ textDecoration: "underline", fontWeight: 700 }}>
              sign up
            </Link>{" "}
            to submit over predictions and climb the leaderboard.
          </span>
        </div>
      ) : (
        <form className="form-stack mt-1" onSubmit={handleSubmit}>
          {message.text && (
            <div
              className={`alert ${message.type === "success" ? "alert-success" : "alert-error"}`}
              style={{ marginBottom: 0 }}
              role="alert"
            >
              {message.type === "success" && <FiCheckCircle aria-hidden="true" />}
              <span>{message.text}</span>
            </div>
          )}

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor={`pred-innings-${matchId}`}>
                Innings
              </label>
              <select
                id={`pred-innings-${matchId}`}
                className="select"
                value={selectedInnings}
                onChange={(e) => setSelectedInnings(Number(e.target.value))}
              >
                <option value={1}>Innings 1</option>
                <option value={2}>Innings 2</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor={`pred-over-${matchId}`}>
                Target Over (1–{maxOvers})
              </label>
              <select
                id={`pred-over-${matchId}`}
                className="select"
                value={selectedOver}
                onChange={(e) => setSelectedOver(Number(e.target.value))}
              >
                {Array.from({ length: maxOvers }, (_, i) => i + 1).map((ov) => (
                  <option key={ov} value={ov}>
                    Over {ov} {selectedInnings === match?.innings && ov <= currentOver ? "(Started/Locked)" : "(Open)"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <span className="form-label">Predicted Runs in Over {selectedOver}</span>
            <div className="bucket-grid" role="radiogroup" aria-label="Run buckets">
              {BUCKETS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={bucket === b.id}
                  className={`bucket-btn ${bucket === b.id ? "selected" : ""}`}
                  onClick={() => setBucket(b.id)}
                  disabled={isLocked || alreadyPredicted}
                >
                  <span className="bucket-range">{b.id}</span>
                  <span className="bucket-label">{b.label}</span>
                </button>
              ))}
            </div>
          </div>

          {isLocked ? (
            <div className="alert alert-warn" style={{ marginBottom: 0 }}>
              <FiLock aria-hidden="true" />
              <span>
                Over {selectedOver} (Innings {selectedInnings}) is locked because it has already started or finished. Pick a later over!
              </span>
            </div>
          ) : alreadyPredicted ? (
            <div className="alert alert-info" style={{ marginBottom: 0 }}>
              <FiCheckCircle aria-hidden="true" />
              <span>You already predicted this over. Points will be scored when it finishes.</span>
            </div>
          ) : (
            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? "Submitting..." : `Submit Prediction (${bucket})`}
            </button>
          )}
        </form>
      )}

      {myPredictions.length > 0 && (
        <div className="mt-2">
          <div className="stat-label mb-1">Your Recent Predictions</div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Inn / Ov</th>
                  <th>Pick</th>
                  <th>Actual</th>
                  <th>Pts</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {myPredictions.slice(0, 8).map((p) => (
                  <tr key={p.id}>
                    <td className="mono">
                      I{p.innings} • O{p.over}
                    </td>
                    <td className="mono">{p.bucket}</td>
                    <td className="mono">
                      {p.status === "scored" ? `${p.actualRuns} (${p.actualBucket})` : "—"}
                    </td>
                    <td className="mono" style={{ fontWeight: 700, color: p.points === 10 ? "var(--accent)" : undefined }}>
                      {p.status === "scored" ? p.points : "—"}
                    </td>
                    <td>
                      <span className={`badge ${p.status === "scored" ? "badge-live" : "badge-warn"}`}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

export default PredictionPanel;
