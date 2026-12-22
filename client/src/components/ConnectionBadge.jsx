import { FiWifi, FiWifiOff, FiRefreshCw } from "react-icons/fi";

const ConnectionBadge = ({ status }) => {
  if (status === "connected") {
    return (
      <span className="badge badge-live" role="status" aria-live="polite">
        <span className="live-dot" aria-hidden="true" />
        <FiWifi aria-hidden="true" /> Live Connected
      </span>
    );
  }
  if (status === "reconnecting" || status === "connecting") {
    return (
      <span className="badge badge-warn" role="status" aria-live="polite">
        <FiRefreshCw aria-hidden="true" /> {status === "connecting" ? "Connecting..." : "Reconnecting..."}
      </span>
    );
  }
  return (
    <span className="badge badge-danger" role="status" aria-live="polite">
      <FiWifiOff aria-hidden="true" /> Disconnected
    </span>
  );
};

export default ConnectionBadge;
