import { FiUser, FiLogOut, FiShield, FiMail } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const ProfilePage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  return (
    <div style={{ maxWidth: 540, margin: "1rem auto" }}>
      <section className="card">
        <div className="flex-between mb-2">
          <h1 className="page-title" style={{ fontSize: "1.45rem" }}>
            <FiUser aria-hidden="true" /> Account Profile
          </h1>
          <span className={`badge ${user?.role === "admin" ? "badge-live" : "badge-info"}`}>
            <FiShield aria-hidden="true" /> {user?.role}
          </span>
        </div>

        <div className="form-stack">
          <div className="card-subtle">
            <div className="stat-label">Name</div>
            <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{user?.name}</div>
          </div>

          <div className="card-subtle">
            <div className="stat-label">
              <FiMail aria-hidden="true" /> Email
            </div>
            <div className="mono">{user?.email}</div>
          </div>

          <div className="card-subtle">
            <div className="stat-label">Role</div>
            <div style={{ textTransform: "capitalize", fontWeight: 600 }}>{user?.role}</div>
          </div>

          <button type="button" className="btn btn-danger btn-full mt-1" onClick={handleLogout}>
            <FiLogOut aria-hidden="true" /> Logout
          </button>
        </div>
      </section>
    </div>
  );
};

export default ProfilePage;
