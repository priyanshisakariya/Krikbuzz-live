import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import {
  FiActivity,
  FiBarChart2,
  FiMessageSquare,
  FiCpu,
  FiTarget,
  FiShield,
  FiUser,
  FiMenu,
  FiX,
  FiLogOut,
  FiHome,
} from "react-icons/fi";
import { MdSportsCricket } from "react-icons/md";
import { useAuth } from "../context/AuthContext";

const navItems = [
  { to: "/", label: "Live", icon: FiHome, end: true },
  { to: "/match/demo", label: "Match Centre", icon: FiActivity },
  { to: "/predictions", label: "Predictions", icon: FiTarget },
  { to: "/leaderboard", label: "Leaderboard", icon: FiBarChart2 },
  { to: "/chat", label: "Fan Chat", icon: FiMessageSquare },
  { to: "/ask", label: "Ask AI", icon: FiCpu },
];

const Navbar = () => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);

  const closeMenu = () => setOpen(false);

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/" className="brand" onClick={closeMenu}>
            <span className="brand-mark" aria-hidden="true">
              <MdSportsCricket />
            </span>
            <span>
              Krikbuzz <span className="brand-accent">Live</span>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            {isAdmin && (
              <NavLink
                to="/admin"
                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              >
                <FiShield aria-hidden="true" />
                <span>Admin</span>
              </NavLink>
            )}
          </nav>

          <div className="nav-actions">
            {isAuthenticated ? (
              <>
                <NavLink
                  to="/profile"
                  className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                >
                  <FiUser aria-hidden="true" />
                  <span>{user?.name?.split(" ")[0]}</span>
                </NavLink>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={logout}
                  aria-label="Log out"
                >
                  <FiLogOut aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-sm">
                  Login
                </Link>
                <Link to="/signup" className="btn btn-primary btn-sm">
                  Sign Up
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
          >
            {open ? <FiX /> : <FiMenu />}
          </button>
        </div>
      </header>

      {open && (
        <div className="mobile-drawer" role="dialog" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={closeMenu}
                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          {isAdmin && (
            <NavLink
              to="/admin"
              onClick={closeMenu}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <FiShield aria-hidden="true" />
              <span>Admin Dashboard</span>
            </NavLink>
          )}
          <div className="mobile-drawer-divider" />
          {isAuthenticated ? (
            <>
              <NavLink
                to="/profile"
                onClick={closeMenu}
                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              >
                <FiUser aria-hidden="true" />
                <span>{user?.name} ({user?.role})</span>
              </NavLink>
              <button
                type="button"
                className="btn btn-secondary btn-full mt-1"
                onClick={() => {
                  logout();
                  closeMenu();
                }}
              >
                <FiLogOut aria-hidden="true" /> Logout
              </button>
            </>
          ) : (
            <div className="grid-2 mt-1">
              <Link to="/login" className="btn btn-secondary" onClick={closeMenu}>
                Login
              </Link>
              <Link to="/signup" className="btn btn-primary" onClick={closeMenu}>
                Sign Up
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default Navbar;
