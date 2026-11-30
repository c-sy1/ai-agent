import { useEffect, useMemo, useState } from "react";
import { api, resolveAssetUrl } from "../api";

const STATUS_META = {
  pending: { label: "待处理", cls: "st-pending" },
  processing: { label: "处理中", cls: "st-processing" },
  replied: { label: "已回复", cls: "st-replied" },
  closed: { label: "已完结", cls: "st-closed" },
};

function formatTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SupportAdmin() {
  const [rows, setRows] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState("replied");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [filter, setFilter] = useState("all");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.adminSupportTickets();
      setRows(res.data || []);
    } catch (e) {
      setError(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => (r.status || "pending") === filter);
  }, [rows, filter]);

  const active = useMemo(
    () => rows.find((r) => r.id === activeId) || null,
    [rows, activeId]
  );

  useEffect(() => {
    if (!active) return;
    setReply(active.admin_reply || "");
    setStatus(active.status === "pending" ? "replied" : active.status || "replied");
  }, [activeId]);

  const submitReply = async () => {
    if (!active) return;
    setSaving(true);
    setError("");
    setOk("");
    try {
      const res = await api.adminSupportReply(active.id, {
        admin_reply: reply.trim(),
        status,
      });
      const updated = res.data;
      setRows((list) => list.map((r) => (r.id === updated.id ? updated : r)));
      setOk("已保存回复");
    } catch (e) {
      setError(e.message || "回复失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-vip-page">
      <header className="admin-vip-toolbar">
        <div className="admin-vip-heading">
          <h1 className="admin-vip-title">反馈工单</h1>
          <div className="admin-vip-stats">
            <span>
              全部 <b>{rows.length}</b>
            </span>
            <span>
              待处理 <b>{rows.filter((r) => r.status === "pending").length}</b>
            </span>
          </div>
        </div>
      </header>

      <div className="admin-tabs" role="tablist">
        {[
          ["all", "全部"],
          ["pending", "待处理"],
          ["processing", "处理中"],
          ["replied", "已回复"],
          ["closed", "已完结"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            className={filter === k ? "on" : ""}
            onClick={() => setFilter(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? <p className="kb-err">{error}</p> : null}
      {ok ? <p className="kb-ok">{ok}</p> : null}

      {loading ? (
        <p className="admin-vip-loading">加载中…</p>
      ) : (
        <div className="admin-support-layout">
          <div className="admin-support-list">
            {filtered.length === 0 ? (
              <p className="admin-muted">暂无工单</p>
            ) : (
              filtered.map((t) => {
                const meta = STATUS_META[t.status] || STATUS_META.pending;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`admin-support-item${activeId === t.id ? " on" : ""}`}
                    onClick={() => setActiveId(t.id)}
                  >
                    <div className="admin-support-item-top">
                      <strong>
                        #{t.id} {t.title || t.ticket_type}
                      </strong>
                      <span className={`help-status ${meta.cls}`}>{meta.label}</span>
                    </div>
                    <span className="admin-muted">
                      {t.nickname || t.username} · {formatTime(t.created_at)}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="admin-support-detail">
            {active ? (
              <>
                <h2>
                  #{active.id} {active.title || active.ticket_type}
                </h2>
                <p className="admin-muted">
                  用户：{active.nickname || active.username}（ID {active.user_id}）
                </p>
                <p className="admin-muted">类型：{active.ticket_type}</p>
                <p className="admin-muted">提交：{formatTime(active.created_at)}</p>
                {active.order_no ? (
                  <p className="admin-muted">订单编号：{active.order_no}</p>
                ) : null}
                <div className="admin-panel" style={{ marginTop: 12 }}>
                  <h3>问题描述</h3>
                  <p style={{ whiteSpace: "pre-wrap" }}>{active.description}</p>
                  {active.screenshot_url ? (
                    <img
                      src={resolveAssetUrl(active.screenshot_url)}
                      alt="截图"
                      style={{
                        marginTop: 12,
                        maxWidth: "100%",
                        borderRadius: 12,
                        border: "1px solid rgba(108,92,231,.12)",
                      }}
                    />
                  ) : null}
                </div>
                {(active.messages || []).length > 0 ? (
                  <div className="admin-panel" style={{ marginTop: 12 }}>
                    <h3>沟通记录</h3>
                    {active.messages.map((m) => (
                      <p key={m.id} className="admin-muted" style={{ whiteSpace: "pre-wrap" }}>
                        <strong>{m.sender === "admin" ? "管理员" : "用户"}</strong>：{m.content}
                      </p>
                    ))}
                  </div>
                ) : null}
                <div className="admin-panel" style={{ marginTop: 12 }}>
                  <h3>管理员回复</h3>
                  <textarea
                    className="admin-kb-textarea"
                    rows={5}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="填写回复内容…"
                  />
                  <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center" }}>
                    <select value={status} onChange={(e) => setStatus(e.target.value)}>
                      <option value="processing">处理中</option>
                      <option value="replied">已回复</option>
                      <option value="closed">已完结</option>
                      <option value="pending">待处理</option>
                    </select>
                    <button
                      type="button"
                      className="admin-btn admin-btn-primary"
                      disabled={saving || !reply.trim()}
                      onClick={submitReply}
                    >
                      {saving ? "保存中…" : "提交回复"}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="admin-muted">选择左侧工单进行处理</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
