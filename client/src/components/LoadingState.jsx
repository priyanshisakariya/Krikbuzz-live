const LoadingState = ({ message = "Loading..." }) => (
  <div className="state-box" role="status" aria-live="polite">
    <div className="spinner" aria-hidden="true" />
    <p>{message}</p>
  </div>
);

export default LoadingState;
