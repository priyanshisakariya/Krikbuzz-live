export const formatBallLabel = (ball) => {
  if (!ball) return "·";
  if (ball.wicket) return "W";
  if (ball.deliveryType === "wide") return `${ball.totalRuns}wd`;
  if (ball.deliveryType === "no_ball") return `${ball.totalRuns}nb`;
  if (ball.deliveryType === "bye") return `${ball.totalRuns}b`;
  if (ball.deliveryType === "leg_bye") return `${ball.totalRuns}lb`;
  return String(ball.runs ?? 0);
};

export const getBallPillClass = (ball) => {
  if (!ball) return "ball-pill";
  if (ball.wicket) return "ball-pill ball-pill-wicket";
  if (ball.deliveryType !== "normal") return "ball-pill ball-pill-extra";
  if (ball.runs === 6) return "ball-pill ball-pill-six";
  if (ball.runs === 4) return "ball-pill ball-pill-four";
  if (ball.runs === 0) return "ball-pill ball-pill-dot";
  return "ball-pill";
};

export const formatTime = (iso) => {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
};

export const getTeamShort = (match, teamName) => {
  if (!match) return "TM";
  if (teamName === match.teamA) return match.teamAShort;
  if (teamName === match.teamB) return match.teamBShort;
  return (teamName || "TM").slice(0, 3).toUpperCase();
};
