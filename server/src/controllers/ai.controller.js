const { getMatchFacts } = require("../services/matchContext.service");
const { answerMatchQuestion } = require("../services/ai.service");
const { AppError } = require("../utils/errors");
const { normalizeMatchId, isValidMatchId } = require("../utils/validation");

const askMatch = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const question =
      typeof req.body.question === "string" ? req.body.question.trim() : "";
    if (!question) {
      throw new AppError("Question is required", 400);
    }
    if (question.length > 300) {
      throw new AppError("Question cannot exceed 300 characters", 400);
    }

    const facts = await getMatchFacts(matchId);
    if (!facts) {
      throw new AppError(`Match '${matchId}' not found`, 404);
    }

    const { answer, source } = await answerMatchQuestion(question, facts);

    return res.status(200).json({
      answer,
      source,
      matchSnapshot: {
        battingTeam: facts.battingTeam,
        totalRuns: facts.totalRuns,
        wickets: facts.wickets,
        overs: facts.overs,
        runRate: facts.runRate,
        totalBallsRecorded: facts.totalBallsRecorded,
      },
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = { askMatch };
