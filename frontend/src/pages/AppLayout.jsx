import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { clearSession, getSession } from "../api";

function NavIcon({ name }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  if (name === "toolbox") {
    return (
      <svg {...common}>
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z" />
      </svg>
    );
  }
  if (name === "map") {
    return (
      <svg {...common}>
        <path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z" />
        <path d="M9 3v15M15 6v15" />
      </svg>
    );
  }
  if (name === "library") {
    return (
      <svg {...common}>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    );
  }
  if (name === "agents") {
    return (
      <svg {...common}>
        <rect x="5" y="8" width="14" height="10" rx="3" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2M9 13h.01M15 13h.01M10 16h4" />
      </svg>
    );
  }
  if (name === "chat") {
    return (
      <svg {...common}>
        <path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 1 1 18 0z" />
      </svg>
    );
  }
  if (name === "works") {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M10 4v16" />
      </svg>
    );
  }
  if (name === "help") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4M12 17h.01" />
      </svg>
    );
  }
  return null;
}

export default function AppLayout() {
  const user = getSession();
  const navigate = useNavigate();
  const username = user?.username || "用户";
  const nickname = (user?.nickname || "").trim();
  const displayName = nickname || username;
  const showLoginName = Boolean(nickname && nickname !== username);
  const isVip = Boolean(user?.is_vip);

  const newChat = () => navigate("/chat");
  const logout = () => {
    clearSession();
    navigate("/login", { replace: true });
  };

  const item = (to, icon, label, end) => (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
      title={label}
    >
      <span className="nav-ico">
        <NavIcon name={icon} />
      </span>
      <span className="nav-label">{label}</span>
    </NavLink>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand" end>
          <div className="brand-icon">A</div>
          Apex AI
        </NavLink>
        <button type="button" className="btn-primary sidebar-new-chat" onClick={newChat}>
          + 新建对话
        </button>
        <nav className="nav-list" aria-label="主导航">
          {item("/toolbox", "toolbox", "工具箱")}
          {item("/map", "map", "地图")}
          {item("/library", "library", "我的知识库")}
          {item("/agents", "agents", "智能体广场")}
          {item("/chat", "chat", "网页版对话记录")}
          {item("/works", "works", "我的作品")}
          {item("/knowledge", "help", "帮助与反馈")}
        </nav>

        <div className="user-menu-wrap">
          <NavLink
            to="/profile"
            className={({ isActive }) => `user-bar user-bar-link${isActive ? " active" : ""}`}
            title="进入个人中心"
          >
            <div className="avatar">{displayName.slice(0, 1)}</div>
            <div className="user-meta">
              <span className="user-display">
                {displayName}
                {isVip ? <i className="user-vip-dot">VIP</i> : null}
              </span>
              {showLoginName ? (
                <span className="user-login">@{username}</span>
              ) : (
                <span className="user-login">个人中心</span>
              )}
            </div>
          </NavLink>
          <button type="button" className="sidebar-logout" onClick={logout}>
            退出登录
          </button>
        </div>
      </aside>
      <div className="main-area">
        <Outlet />
      </div>
    </div>
  );
}
