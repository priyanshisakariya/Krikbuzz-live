import ConnectionBadge from "./ConnectionBadge";
import { formatBallLabel, getBallPillClass, getTeamShort } from "../utils/cricket";

const Scoreboard = ({ match, recentBalls = [], connectionStatus }) => {
  if (!match) return null;

  const battingShort = getTeamShort(match, match.battingTeam);
  const bowlingShort = getTeamShort(match, match.bowlingTeam);
  const currentOverNum = Math.min(match.totalOvers, Math.floor((match.legalBalls || 0) / 6) + 1);

  return (
    <section className="scoreboard-hero" aria-label="Live scoreboard">
      <div className="scoreboard-top">
        <div className="flex-row">
          <span className={`badge ${match.status === "live" ? "badge-live" : "badge-info"}`}>
            <span className="live-dot" aria-hidden="true" />
            {match.status === "live"
              ? `Innings ${match.innings} • Live`
              : match.status === "completed"
              ? "Completed"
              : "Innings Break"}
          </span>
          <span className="badge badge-muted">
            {match.format} • {match.totalOvers} Ov • Match ID: {match.matchId}
          </span>
        </div>
        {connectionStatus && <ConnectionBadge status={connectionStatus} />}
      </div>

      <div className="teams-score-row">
        <div className="team-chip">
          <div className="team-logo" aria-hidden="true">
            {battingShort}
          </div>
          <div>
            <div className="stat-label">Batting</div>
            <div style={{ fontSize: "1.2rem", fontWeight: 700 }}>{match.battingTeam}</div>
          </div>
        </div>

        <div style={{ textAlign: "right" }}>
          <div className="main-score" data-testid="scoreboard-score">
            {match.totalRuns}/{match.wickets}
          </div>
          <div className="muted mono small">
            {match.overs} overs • CRR {Number(match.runRate || 0).toFixed(2)}
          </div>
        </div>
      </div>

      {match.firstInnings?.battingTeam && (
        <div className="alert alert-info mt-2" style={{ marginBottom: 0 }}>
          <span>
            1st Innings: <strong>{match.firstInnings.battingTeam}</strong>{" "}
            {match.firstInnings.totalRuns}/{match.firstInnings.wickets} ({match.firstInnings.overs} ov)
            {match.target ? (
              <>
                {" "}• Target: <strong>{match.target}</strong>{" "}
                (Need {Math.max(0, match.target - match.totalRuns)} runs)
              </>
            ) : null}
          </span>
        </div>
      )}

      {match.result && (
        <div className="alert alert-success mt-2" style={{ marginBottom: 0 }}>
          <strong>{match.result}</strong> — Next demo match loops automatically.
        </div>
      )}

      <div className="score-meta-grid">
        <div>
          <div className="stat-label">Bowling ({bowlingShort})</div>
          <div className="stat-value" style={{ fontFamily: "var(--font-sans)", fontSize: "0.96rem" }}>
            {match.currentBowler || "—"}
          </div>
        </div>
        <div>
          <div className="stat-label">Current Over</div>
          <div className="stat-value">
            Over {currentOverNum} ({match.overs})
          </div>
        </div>
        <div>
          <div className="stat-label">Extras</div>
          <div className="stat-value">{match.extras?.total ?? 0}</div>
        </div>
        <div>
          <div className="stat-label">Last Seq</div>
          <div className="stat-value">#{match.currentSeq ?? 0}</div>
        </div>
      </div>

      {match.currentBatters?.length > 0 && (
        <div className="grid-2 mt-2">
          {match.currentBatters.map((b, i) => (
            <div key={b.name} className="card-subtle flex-between">
              <span style={{ fontWeight: i === 0 ? 700 : 500 }}>
                {b.name} {i === 0 ? "*" : ""}
              </span>
              <span className="mono small">
                {b.runs} ({b.balls})
              </span>
            </div>
          ))}
        </div>
      )}

      {recentBalls.length > 0 && (
        <div className="mt-2">
          <div className="stat-label">Recent Balls</div>
          <div className="recent-balls" aria-label="Recent deliveries">
            {recentBalls.slice(0, 12).reverse().map((b) => (
              <span
                key={b.seq}
                className={getBallPillClass(b)}
                title={`#${b.seq} (${b.overDisplay}) ${b.commentary || ""}`}
              >
                {formatBallLabel(b)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default Scoreboard;
