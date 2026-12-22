import { useCallback, useEffect, useState } from "react";
import { FiShield, FiPlay, FiSquare, FiRotateCcw, FiZap, FiRefreshCw } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import LoadingState from "../components/LoadingState";
import Scoreboard from "../components/Scoreboard";

const AdminDashboardPage = () => {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadInfo = useCallback(async () => {
    try {
      const res = await api.get("/matches/demo/simulator");
      setInfo(res.data);
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err, "Failed to load admin status.") });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInfo();
    const timer = setInterval(loadInfo, 5000);
    return () => clearInterval(timer);
  }, [loadInfo]);

  const runAction = async (payload, label) => {
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await api.post("/matches/demo/simulate", payload);
      setFeedback({ type: "success", text: res.data.message || `${label} succeeded.` });
      await loadInfo();
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err, `${label} failed.`) });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState message="Loading admin controls..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FiShield aria-hidden="true" /> Admin Dashboard
          </h1>
          <p className="page-subtitle">Protected match simulator and live connection controls.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadInfo} disabled={busy}>
          <FiRefreshCw aria-hidden="true" /> Refresh Status
        </button>
      </div>

      {feedback.text && (
        <div
          className={`alert ${feedback.type === "success" ? "alert-success" : "alert-error"}`}
          role="alert"
        >
          {feedback.text}
        </div>
      )}

      {info && (
        <>
          <div className="grid-3 mb-2">
            <div className="card">
              <div className="stat-label">Simulator Status</div>
              <div className="mt-1">
                <span className={`badge ${info.simulator?.running ? "badge-live" : "badge-danger"}`}>
                  {info.simulator?.running ? "Running" : "Stopped"}
                </span>
              </div>
              <div className="muted small mt-1 mono">
                Interval: {info.simulator?.intervalMs}ms
              </div>
            </div>
            <div className="card">
              <div className="stat-label">Live WS Clients (demo)</div>
              <div className="stat-value" style={{ fontSize: "1.6rem" }}>
                {info.connectedClients}
              </div>
              <div className="muted small">Total across server: {info.totalConnectedClients}</div>
            </div>
            <div className="card">
              <div className="stat-label">Match Cycle &amp; Seq</div>
              <div className="stat-value" style={{ fontSize: "1.4rem" }}>
                Cycle {info.match?.cycle} • #{info.match?.currentSeq}
              </div>
              <div className="muted small">
                {info.simulator?.lastGeneratedAt
                  ? `Last ball: ${new Date(info.simulator.lastGeneratedAt).toLocaleTimeString()}`
                  : "Waiting for next tick"}
              </div>
            </div>
          </div>

          <section className="card mb-2">
            <h2 className="card-title">Simulator Controls</h2>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => runAction({ action: "ball", count: 1 }, "Simulate 1 ball")}
              >
                <FiZap aria-hidden="true" /> Simulate 1 Ball
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => runAction({ action: "ball", count: 6 }, "Simulate 6 balls")}
              >
                <FiZap aria-hidden="true" /> Simulate 6 Balls
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || info.simulator?.running}
                onClick={() => runAction({ action: "start" }, "Start simulator")}
              >
                <FiPlay aria-hidden="true" /> Start Loop
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy || !info.simulator?.running}
                onClick={() => runAction({ action: "stop" }, "Stop simulator")}
              >
                <FiSquare aria-hidden="true" /> Stop Loop
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => runAction({ action: "reset" }, "Reset match")}
              >
                <FiRotateCcw aria-hidden="true" /> New Match Cycle
              </button>
            </div>
          </section>

          <Scoreboard match={info.match} />
        </>
      )}
    </div>
  );
};

export default AdminDashboardPage;
