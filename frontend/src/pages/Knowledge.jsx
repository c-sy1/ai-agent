import { useEffect, useMemo, useState } from "react";
import { api, resolveAssetUrl } from "../api";

const CATS = ["全部", "使用说明", "业务资料", "常见问题"];
const CAT_TONE = {
  使用说明: "tone-green",
  业务资料: "tone-amber",
  常见问题: "tone-red",
};

const TICKET_TYPES = [
  "VIP充值",
  "文档上传",
  "优惠券使用",
  "功能异常",
  "产品问题",
  "订单问题",
  "其他",
];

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

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

function HelpPage() {
  const [tab, setTab] = useState("tickets");
  const [faqs, setFaqs] = useState([]);
  const [faqOpen, setFaqOpen] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [followup, setFollowup] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [form, setForm] = useState({
    ticket_type: "产品问题",
    description: "",
    order_no: "",
    screenshot_base64: "",
    screenshot_name: "",
  });

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === activeId) || null,
    [tickets, activeId]
  );

  const loadFaq = async () => {
    const res = await api.knowledgeDocs("常见问题");
    setFaqs(res.data || []);
  };

  const loadTickets = async () => {
    const res = await api.mySupportTickets();
    setTickets(res.data || []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      const errs = [];
      try {
        await loadFaq();
      } catch (e) {
        errs.push(e.message || "FAQ 加载失败");
      }
      try {
        await loadTickets();
      } catch (e) {
        errs.push(e.message || "工单加载失败");
      }
      if (!cancelled && errs.length) setError(errs.join("；"));
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onPickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("请上传图片截图");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("截图请小于 8MB");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((f) => ({
        ...f,
        screenshot_base64: String(dataUrl),
        screenshot_name: file.name,
      }));
      setError("");
    } catch (err) {
      setError(err.message || "读取截图失败");
    }
  };

  const submitTicket = async () => {
    setError("");
    setOk("");
    setSaving(true);
    try {
      const res = await api.createSupportTicket({
        ticket_type: form.ticket_type,
        description: form.description.trim(),
        order_no: form.order_no.trim(),
        screenshot_base64: form.screenshot_base64,
      });
      const row = res.data;
      setTickets((list) => [row, ...list]);
      setForm({
        ticket_type: "产品问题",
        description: "",
        order_no: "",
        screenshot_base64: "",
        screenshot_name: "",
      });
      setShowForm(false);
      setActiveId(row.id);
      setOk("反馈已提交，管理员将尽快核查回复");
      setTab("tickets");
    } catch (e) {
      setError(e.message || "提交失败");
    } finally {
      setSaving(false);
    }
  };

  const sendFollowup = async () => {
    if (!activeTicket) return;
    setError("");
    setOk("");
    setSaving(true);
    try {
      const res = await api.followupSupportTicket(activeTicket.id, {
        content: followup.trim(),
      });
      const row = res.data;
      setTickets((list) => list.map((t) => (t.id === row.id ? row : t)));
      setFollowup("");
      setOk("留言已发送");
    } catch (e) {
      setError(e.message || "留言失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-scroll help-page">
      <header className="help-header">
        <div>
          <p className="help-eyebrow">Help & Feedback</p>
          <h1>帮助与反馈</h1>
          <p className="help-lead">
            常见 FAQ 与反馈工单：遇到产品、订单、知识库相关问题，可提交工单联系管理员。
          </p>
        </div>
      </header>

      <div className="help-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={tab === "faq" ? "on" : ""}
          aria-selected={tab === "faq"}
          onClick={() => setTab("faq")}
        >
          常见 FAQ
        </button>
        <button
          type="button"
          role="tab"
          className={tab === "tickets" ? "on" : ""}
          aria-selected={tab === "tickets"}
          onClick={() => setTab("tickets")}
        >
          我的反馈工单
        </button>
      </div>

      {error ? <p className="help-err">{error}</p> : null}
      {ok ? <p className="help-ok">{ok}</p> : null}

      {tab === "faq" ? (
        <section className="help-card">
          <div className="help-card-head">
            <h2>平台常见问题</h2>
            <p>内容由管理员后台维护，点击展开查看答案。</p>
          </div>
          {loading ? (
            <p className="help-muted">加载中…</p>
          ) : faqs.length === 0 ? (
            <p className="help-muted">暂无 FAQ，请稍后再看或直接提交反馈。</p>
          ) : (
            <div className="help-faq-list">
              {faqs.map((item) => {
                const open = faqOpen === item.id;
                return (
                  <article key={item.id} className={`help-faq-item${open ? " open" : ""}`}>
                    <button
                      type="button"
                      className="help-faq-q"
                      onClick={() => setFaqOpen(open ? null : item.id)}
                    >
                      <span>{item.title}</span>
                      <i>{open ? "−" : "+"}</i>
                    </button>
                    {open ? <div className="help-faq-a">{item.content}</div> : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="help-card">
          <div className="help-card-head help-card-head-row">
            <div>
              <h2>我的反馈工单</h2>
              <p>点击工单查看详情与管理员回复，可继续追加留言。</p>
            </div>
            <button
              type="button"
              className="help-btn-primary"
              onClick={() => {
                setShowForm((v) => !v);
                setOk("");
                setError("");
              }}
            >
              {showForm ? "收起表单" : "新建反馈"}
            </button>
          </div>

          {showForm ? (
            <div className="help-form">
              <label className="help-field">
                <span>反馈类型</span>
                <select
                  value={form.ticket_type}
                  onChange={(e) => setForm((f) => ({ ...f, ticket_type: e.target.value }))}
                >
                  {TICKET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="help-field">
                <span>问题描述</span>
                <textarea
                  rows={4}
                  placeholder="请描述你遇到的问题…"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
              <label className="help-field">
                <span>截图上传（可选）</span>
                <div className="help-upload-row">
                  <label className="help-upload-btn">
                    选择图片
                    <input type="file" accept="image/*" hidden onChange={onPickImage} />
                  </label>
                  <span className="help-muted">{form.screenshot_name || "未选择文件"}</span>
                  {form.screenshot_base64 ? (
                    <button
                      type="button"
                      className="help-link-btn"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          screenshot_base64: "",
                          screenshot_name: "",
                        }))
                      }
                    >
                      清除
                    </button>
                  ) : null}
                </div>
                {form.screenshot_base64 ? (
                  <img className="help-shot-preview" src={form.screenshot_base64} alt="截图预览" />
                ) : null}
              </label>
              <label className="help-field">
                <span>订单编号（可选）</span>
                <input
                  placeholder="如有支付 / 订单相关问题可填写"
                  value={form.order_no}
                  onChange={(e) => setForm((f) => ({ ...f, order_no: e.target.value }))}
                />
              </label>
              <div className="help-form-actions">
                <button
                  type="button"
                  className="help-btn-primary"
                  disabled={saving || form.description.trim().length < 5}
                  onClick={submitTicket}
                >
                  {saving ? "提交中…" : "提交反馈"}
                </button>
              </div>
            </div>
          ) : null}

          {loading ? (
            <p className="help-muted">加载中…</p>
          ) : tickets.length === 0 ? (
            <p className="help-muted">还没有工单，点击右上角「新建反馈」提交问题。</p>
          ) : (
            <div className="help-ticket-layout">
              <div className="help-ticket-list">
                {tickets.map((t) => {
                  const meta = STATUS_META[t.status] || STATUS_META.pending;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`help-ticket-row${activeId === t.id ? " on" : ""}`}
                      onClick={() => {
                        setActiveId(t.id);
                        setFollowup("");
                        setOk("");
                      }}
                    >
                      <div className="help-ticket-row-top">
                        <strong>{t.title || t.ticket_type}</strong>
                        <span className={`help-status ${meta.cls}`}>{meta.label}</span>
                      </div>
                      <span className="help-ticket-time">{formatTime(t.created_at)}</span>
                    </button>
                  );
                })}
              </div>

              <div className="help-ticket-detail">
                {activeTicket ? (
                  <>
                    <div className="help-ticket-detail-head">
                      <h3>{activeTicket.title || activeTicket.ticket_type}</h3>
                      <span
                        className={`help-status ${(STATUS_META[activeTicket.status] || STATUS_META.pending).cls}`}
                      >
                        {(STATUS_META[activeTicket.status] || STATUS_META.pending).label}
                      </span>
                    </div>
                    <p className="help-muted">反馈类型：{activeTicket.ticket_type}</p>
                    <p className="help-muted">提交时间：{formatTime(activeTicket.created_at)}</p>
                    {activeTicket.order_no ? (
                      <p className="help-muted">订单编号：{activeTicket.order_no}</p>
                    ) : null}

                    <div className="help-detail-block">
                      <h4>问题描述</h4>
                      <p>{activeTicket.description}</p>
                    </div>

                    {activeTicket.screenshot_url ? (
                      <div className="help-detail-block">
                        <h4>上传截图</h4>
                        <img
                          className="help-shot-preview"
                          src={resolveAssetUrl(activeTicket.screenshot_url)}
                          alt="工单截图"
                        />
                      </div>
                    ) : null}

                    <div className="help-detail-block help-reply-block">
                      <h4>管理员回复</h4>
                      {activeTicket.admin_reply ? (
                        <p>{activeTicket.admin_reply}</p>
                      ) : (
                        <p className="help-muted">暂未回复，请耐心等待。</p>
                      )}
                    </div>

                    {(activeTicket.messages || []).length > 0 ? (
                      <div className="help-detail-block">
                        <h4>沟通记录</h4>
                        <div className="help-msg-list">
                          {activeTicket.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`help-msg ${m.sender === "admin" ? "admin" : "user"}`}
                            >
                              <div className="help-msg-meta">
                                {m.sender === "admin" ? "管理员" : "我"} · {formatTime(m.created_at)}
                              </div>
                              <p>{m.content}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {activeTicket.status !== "closed" ? (
                      <div className="help-followup">
                        <h4>追加留言</h4>
                        <textarea
                          rows={3}
                          placeholder="继续补充说明，管理员会看到…"
                          value={followup}
                          onChange={(e) => setFollowup(e.target.value)}
                        />
                        <button
                          type="button"
                          className="help-btn-primary"
                          disabled={saving || followup.trim().length < 2}
                          onClick={sendFollowup}
                        >
                          {saving ? "发送中…" : "发送留言"}
                        </button>
                      </div>
                    ) : (
                      <p className="help-muted" style={{ marginTop: 12 }}>
                        工单已完结，如需帮助请新建反馈。
                      </p>
                    )}
                  </>
                ) : (
                  <p className="help-muted">选择左侧工单查看详情与回复。</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function Knowledge({ manage = false }) {
  const canManage = Boolean(manage);
  const [category, setCategory] = useState("全部");
  const [docs, setDocs] = useState([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [newCat, setNewCat] = useState("业务资料");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.knowledgeDocs(category === "全部" ? "" : category);
      setDocs(res.data || []);
    } catch (e) {
      setError(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!canManage) return;
    load();
  }, [category, canManage]);

  if (!canManage) {
    return <HelpPage />;
  }

  const create = async () => {
    setError("");
    setOk("");
    setSaving(true);
    try {
      await api.knowledgeCreate({
        title: title.trim(),
        content: content.trim(),
        category: newCat,
      });
      setTitle("");
      setContent("");
      setOk("已保存到知识库");
      load();
    } catch (e) {
      setError(e.message || "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("确定删除该文档？")) return;
    try {
      await api.knowledgeRemove(id);
      if (expanded === id) setExpanded(null);
      load();
    } catch (e) {
      setError(e.message || "删除失败");
    }
  };

  return (
    <div className="admin-vip-page admin-kb-page">
      <header className="admin-vip-toolbar">
        <div className="admin-vip-heading">
          <h1 className="admin-vip-title">知识库维护</h1>
          <div className="admin-vip-stats">
            <span>
              文档 <b>{docs.length}</b>
            </span>
            <span>
              分类 <b>{category}</b>
            </span>
          </div>
        </div>
      </header>

      <section className="admin-kb-composer">
        <div className="admin-kb-composer-top">
          <h2>新增资料</h2>
          <div className="admin-kb-cat-select">
            {CATS.filter((c) => c !== "全部").map((c) => (
              <button
                key={c}
                type="button"
                className={`admin-kb-chip${newCat === c ? " on" : ""}`}
                onClick={() => setNewCat(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <input
          className="admin-kb-input"
          placeholder="标题，例如：VIP 套餐说明"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="admin-kb-textarea"
          rows={4}
          placeholder="粘贴正文：使用说明、业务资料、常见问题…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className="admin-kb-composer-actions">
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            disabled={saving || !title.trim() || !content.trim()}
            onClick={create}
          >
            {saving ? "保存中…" : "保存"}
          </button>
          {ok && <span className="kb-ok">{ok}</span>}
          {error && <span className="kb-err">{error}</span>}
        </div>
      </section>

      <div className="admin-tabs" role="tablist">
        {CATS.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            className={category === c ? "on" : ""}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="admin-vip-loading">加载中…</p>
      ) : docs.length === 0 ? (
        <div className="admin-panel">
          <p className="admin-empty">该分类暂无文档，上方可新增。</p>
        </div>
      ) : (
        <div className="admin-kb-list">
          {docs.map((d) => {
            const open = expanded === d.id;
            return (
              <article key={d.id} className={`admin-kb-item${open ? " open" : ""}`}>
                <button
                  type="button"
                  className="admin-kb-item-main"
                  onClick={() => setExpanded(open ? null : d.id)}
                >
                  <span className={`admin-pill kb-cat ${CAT_TONE[d.category] || ""}`}>
                    {d.category}
                  </span>
                  <div className="admin-kb-item-text">
                    <strong>{d.title}</strong>
                    <p>
                      {open
                        ? d.content
                        : `${d.content.slice(0, 100)}${d.content.length > 100 ? "…" : ""}`}
                    </p>
                  </div>
                  <span className="admin-kb-chevron">{open ? "收起" : "展开"}</span>
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost"
                  onClick={() => remove(d.id)}
                >
                  删除
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
