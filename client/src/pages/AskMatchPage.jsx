import { FiCpu } from "react-icons/fi";
import AskMatchPanel from "../components/AskMatchPanel";

const AskMatchPage = () => (
  <div>
    <div className="page-header">
      <div>
        <h1 className="page-title">
          <FiCpu aria-hidden="true" /> Ask the Match
        </h1>
        <p className="page-subtitle">
          Query verified ball-by-ball statistics from MongoDB with AI-assisted natural explanations.
        </p>
      </div>
    </div>
    <AskMatchPanel matchId="demo" />
  </div>
);

export default AskMatchPage;
