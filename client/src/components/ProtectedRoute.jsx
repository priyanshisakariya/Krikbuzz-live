import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import LoadingState from "./LoadingState";

const ProtectedRoute = ({ children, requireAdmin = false }) => {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState message="Checking your session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <section className="card" style={{ maxWidth: 520, margin: "2rem auto", textAlign: "center" }}>
        <span className="badge badge-danger">403 Forbidden</span>
        <h2 style={{ margin: "0.75rem 0 0.4rem" }}>Admin Access Required</h2>
        <p className="muted">
          Your account does not have permission to access the Match Admin Dashboard.
        </p>
      </section>
    );
  }

  return children;
};

export default ProtectedRoute;
