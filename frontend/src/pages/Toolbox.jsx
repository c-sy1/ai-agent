import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, getSession } from "../api";
import ToolPanel from "../components/ToolPanel";

const OFFICIAL_GRADIENTS = [
  "linear-gradient(135deg,#fd79a8,#e84393)",
  "linear-gradient(135deg,#74b9ff,#0984e3)",
  "linear-gradient(135deg,#a29bfe,#6c5ce7)",
  "linear-gradient(135deg,#ffeaa7,#fdcb6e)",
];

function toolBadges(tool) {
  const name = tool?.name || "";
  const tags = [];
  if (tool?.vip_required || name.includes("PPT") || name.includes("视频")) {
    tags.push({ key: "vip", text: "VIP 畅用", tone: "vip" });
  } else if (name.includes("画") || name.includes("图") || name.includes("修")) {
    tags.push({ key: "free", text: "今日可试用", tone: "free" });
  } else {
    tags.push({ key: "open", text: "立即体验", tone: "open" });
  }
  if (tool?.tag) tags.push({ key: "tag", text: tool.tag, tone: "tag" });
  if (name.includes("写作") || name.includes("翻译") || name.includes("PPT")) {
    tags.push({ key: "hot", text: "热门", tone: "hot" });
  }
  return tags.slice(0, 2);
}

function ToolCard({ tool, variant, gradient, onOpen }) {
  const badges = toolBadges(tool);
  const clickable = { cursor: "pointer", transition: "transform 0.15s ease, box-shadow 0.15s ease" };
  const hoverProps = {
    onMouseEnter: (e) => {
      e.currentTarget.style.transform = "translateY(-2px)";
      e.currentTarget.style.boxShadow = "0 12px 28px rgba(108, 92, 231, 0.18)";
    },
    onMouseLeave: (e) => {
      e.currentTarget.style.transform = "";
      e.currentTarget.style.boxShadow = "";
    },
  };

  if (variant === "official") {
    return (
      <div
        role="button"
        tabIndex={0}
        className="official-card card"
        style={{ background: gradient, ...clickable }}
        onClick={() => onOpen(tool)}
        onKeyDown={(e) => e.key === "Enter" && onOpen(tool)}
        {...hoverProps}
      >
        <div className="tool-card-badges">
          {badges.map((b) => (
            <span key={b.key} className={`tool-badge tone-${b.tone}`}>
              {b.text}
            </span>
          ))}
        </div>
        <span style={{ fontSize: 32 }}>{tool.icon}</span>
        <h3>{tool.name}</h3>
        <p style={{ fontSize: 13, margin: "0 0 8px", opacity: 0.95 }}>{tool.description}</p>
        <span className="chip" style={{ background: "rgba(255,255,255,0.25)", border: "none" }}>
          点开即用 →
        </span>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      className="card tool-sm-card"
      style={clickable}
      onClick={() => onOpen(tool)}
      onKeyDown={(e) => e.key === "Enter" && onOpen(tool)}
      {...hoverProps}
    >
      <span style={{ fontSize: 28 }}>{tool.icon}</span>
      <div>
        <div className="tool-card-badges compact">
          {badges.map((b) => (
            <span key={b.key} className={`tool-badge tone-${b.tone}`}>
              {b.text}
            </span>
          ))}
        </div>
        <strong>{tool.name}</strong>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: "#636e72" }}>{tool.description}</p>
        <span style={{ fontSize: 12, color: "#6c5ce7", fontWeight: 600 }}>免费点开试用</span>
      </div>
    </div>
  );
}

export default function Toolbox() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const session = getSession();
  const [all, setAll] = useState([]);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [activeTool, setActiveTool] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [usage, setUsage] = useState(null);
  const [isVip, setIsVip] = useState(Boolean(session?.is_vip));

  const openTool = (tool) => {
    const name = tool?.name || "";
    if (name.includes("地图") || name.includes("路线")) {
      navigate("/map");
      return;
    }
    setActiveTool(tool);
  };

  useEffect(() => {
    const fromUrl = searchParams.get("q");
    if (fromUrl != null) setQ(fromUrl);
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    api
      .tools()
      .then((r) => {
        const list = r.data || [];
        setAll(list);
        setError("");
        const keyword = (searchParams.get("q") || "").trim();
        if (keyword) {
          const hit = list.find(
            (t) =>
              (t.name || "").includes(keyword) ||
              (t.description || "").includes(keyword) ||
              (t.name || "").includes("修复") ||
              (t.name || "").includes("照片")
          );
          if (hit) {
            if ((hit.name || "").includes("地图")) navigate("/map");
            else setActiveTool(hit);
          }
        }
      })
      .catch((e) => setError(e.message || "工具列表加载失败"))
      .finally(() => setLoading(false));
  }, [searchParams, navigate]);

  useEffect(() => {
    if (!session?.user_id) return undefined;
    let cancelled = false;
    Promise.all([
      api.usage(session.user_id).catch(() => null),
      api.vipStatus(session.user_id).catch(() => null),
    ]).then(([usageRes, vipRes]) => {
      if (cancelled) return;
      if (usageRes?.data) setUsage(usageRes.data);
      if (vipRes?.data) setIsVip(Boolean(vipRes.data.is_vip));
    });
    return () => {
      cancelled = true;
    };
  }, [session?.user_id]);

  const filtered = useMemo(() => {
    if (!q.trim()) return all;
    const k = q.trim().toLowerCase();
    return all.filter(
      (t) => t.name.toLowerCase().includes(k) || t.description.toLowerCase().includes(k)
    );
  }, [all, q]);

  const official = filtered.filter((t) => t.category === "official");
  const office = filtered.filter((t) => t.category === "office");
  const life = filtered.filter((t) => t.category === "life");

  const chatLeft = usage?.chat?.remain ?? null;
  const imageLeft = usage?.image?.remain ?? null;
  const chatUnlimited = Boolean(usage?.chat?.unlimited);
  const imageUnlimited = Boolean(usage?.image?.unlimited);

  return (
    <>
      <div className="page-scroll">
        <div className="hero toolbox-hero">
          <h1>全部工具都能点开试用</h1>
          <p>VIP 不是把工具藏起来，而是给你更高额度、更快产出，视频与 PPT 更畅用。</p>
        </div>

        <div className="toolbox-convert">
          <div className="toolbox-convert-main">
            <strong>{isVip ? "你已是 VIP，额度更高" : "先免费爽用，不够再升级"}</strong>
            <p>
              {session?.user_id
                ? isVip
                  ? "继续创作即可；额度会明显高于普通用户。"
                  : chatLeft != null
                    ? `今日还可试用：对话 ${chatUnlimited ? "不限" : `${chatLeft} 次`} · 生图 ${
                        imageUnlimited ? "不限" : `${imageLeft} 次`
                      }。用完可开通 VIP 继续。`
                    : "登录后可查看今日剩余免费额度。"
                : "登录后即可试用写作、生图、修图等；额度用完再开通 VIP。"}
            </p>
          </div>
          {!isVip && (
            <button
              type="button"
              className="btn-primary toolbox-vip-btn"
              onClick={() => navigate("/profile")}
            >
              查看 VIP 权益
            </button>
          )}
        </div>

        <div className="toolbox-value-row">
          <div className="toolbox-value-item">
            <b>全开放</b>
            <span>工具都能点，先体验价值</span>
          </div>
          <div className="toolbox-value-item">
            <b>额度差异</b>
            <span>免费有日限，VIP 更高更稳</span>
          </div>
          <div className="toolbox-value-item">
            <b>畅用加成</b>
            <span>视频 / PPT 等在 VIP 下更完整</span>
          </div>
        </div>

        <div className="search-bar">
          <span>🔍</span>
          <input
            placeholder="搜索工具名称，例如：写作、修图、PPT"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {loading && <p style={{ color: "#636e72" }}>工具加载中…</p>}
        {error && (
          <p style={{ color: "#c0392b", marginBottom: 16 }}>
            {error === "NETWORK" ? "后端未启动，请先启动服务后再刷新" : error}
          </p>
        )}
        {!loading && !error && filtered.length === 0 && (
          <p style={{ color: "#636e72", marginBottom: 16 }}>暂无工具数据</p>
        )}

        <h2 style={{ marginBottom: 16 }}>官方推荐</h2>
        <div className="tool-grid-official">
          {official.map((t, i) => (
            <ToolCard
              key={t.id}
              tool={t}
              variant="official"
              gradient={OFFICIAL_GRADIENTS[i % OFFICIAL_GRADIENTS.length]}
              onOpen={openTool}
            />
          ))}
        </div>

        <h2 style={{ marginBottom: 16 }}>办公效率</h2>
        <div className="tool-grid-sm" style={{ marginBottom: 32 }}>
          {office.map((t) => (
            <ToolCard key={t.id} tool={t} onOpen={openTool} />
          ))}
        </div>

        <h2 style={{ marginBottom: 16 }}>生活实用</h2>
        <div className="tool-grid-sm">
          {life.map((t) => (
            <ToolCard key={t.id} tool={t} onOpen={openTool} />
          ))}
        </div>
      </div>

      <ToolPanel tool={activeTool} onClose={() => setActiveTool(null)} />
    </>
  );
}
