import { useCallback, useEffect, useState } from "react";
import { FiBarChart2, FiRefreshCw } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import { useMatchSocket } from "../hooks/useMatchSocket";
import LeaderboardPanel from "../components/LeaderboardPanel";
import ConnectionBadge from "../components/ConnectionBadge";

const LeaderboardPage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/matches/demo/leaderboard");
      setRows(res.data.leaderboard || []);
      setError("");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load leaderboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { connectionStatus } = useMatchSocket({
    matchId: "demo",
    onLeaderboard: setRows,
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FiBarChart2 aria-hidden="true" /> Fan Leaderboard
          </h1>
          <p className="page-subtitle">Live rankings updated automatically after each over is scored.</p>
        </div>
        <div className="flex-row">
          <ConnectionBadge status={connectionStatus} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
            <FiRefreshCw aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <LeaderboardPanel rows={rows} loading={loading} error={error} />
    </div>
  );
};

export default LeaderboardPage;
