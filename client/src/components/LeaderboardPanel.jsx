import { FiAward } from "react-icons/fi";
import LoadingState from "./LoadingState";

const LeaderboardPanel = ({ rows = [], loading = false, error = "" }) => {
  return (
    <section className="card" aria-label="Prediction leaderboard">
      <div className="flex-between mb-1">
        <h3 className="card-title" style={{ margin: 0 }}>
          <FiAward aria-hidden="true" /> Live Leaderboard
        </h3>
        <span className="badge badge-muted">{rows.length} fans</span>
      </div>

      {loading ? (
        <LoadingState message="Loading standings..." />
      ) : error ? (
        <div className="alert alert-error">{error}</div>
      ) : rows.length === 0 ? (
        <div className="state-box" style={{ padding: "1.4rem 0.5rem" }}>
          <p className="small">No scored predictions yet. Submit a pick before the next over starts!</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Fan</th>
                <th>Points</th>
                <th>Exact</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.userId}>
                  <td className="mono" style={{ fontWeight: 800 }}>
                    #{row.rank}
                  </td>
                  <td style={{ fontWeight: 600 }}>{row.name}</td>
                  <td className="mono" style={{ color: "var(--accent)", fontWeight: 800 }}>
                    {row.totalPoints}
                  </td>
                  <td className="mono">{row.correctPredictions}</td>
                  <td className="mono muted">{row.totalPredictions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default LeaderboardPanel;
