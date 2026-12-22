import { useCallback, useEffect, useState } from "react";
import { FiTarget } from "react-icons/fi";
import api, { extractErrorMessage } from "../services/api";
import { useMatchSocket } from "../hooks/useMatchSocket";
import PredictionPanel from "../components/PredictionPanel";
import Scoreboard from "../components/Scoreboard";
import LoadingState from "../components/LoadingState";

const PredictionsPage = () => {
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMatch = useCallback(async () => {
    try {
      const res = await api.get("/matches/demo");
      setMatch(res.data.match);
      setError("");
    } catch (err) {
      setError(extractErrorMessage(err, "Unable to load match data."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatch();
  }, [loadMatch]);

  const { connectionStatus } = useMatchSocket({
    matchId: "demo",
    enabled: !loading && !error,
    onMatch: setMatch,
  });

  if (loading) return <LoadingState message="Loading live over predictions..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FiTarget aria-hidden="true" /> Over Predictions
          </h1>
          <p className="page-subtitle">
            Pick runs before the over begins: 0–5, 6–10, or 11+. Exact = 10 pts, adjacent = 3 pts.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {match && <Scoreboard match={match} connectionStatus={connectionStatus} />}
      <PredictionPanel match={match} matchId="demo" />
    </div>
  );
};

export default PredictionsPage;
