import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, resolveAssetUrl } from "../api";

const CATS = ["全部", "使用说明", "业务资料", "常见问题"];

const TYPE_ICON = {
  txt: "📄",
  pdf: "📕",
  docx: "📘",
};

function formatTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatSize(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(1)} MB`;
}

export default function Library() {
  const [mainTab, setMainTab] = useState("public");
  const [category, setCategory] = useState("全部");
  const [publicDocs, setPublicDocs] = useState([]);
  const [myFiles, setMyFiles] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const loadPublic = async () => {
    const res = await api.knowledgeDocs(category === "全部" ? "" : category);
    setPublicDocs(res.data || []);
  };

  const loadMine = async () => {
    const res = await api.userKbFiles();
    setMyFiles(res.data || []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        if (mainTab === "public") await loadPublic();
        else await loadMine();
      } catch (e) {
        if (!cancelled) setError(e.message || "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mainTab, category]);

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (!["txt", "pdf", "docx"].includes(ext)) {
      setError("仅支持 txt、pdf、docx");
      return;
    }
    setUploading(true);
    setError("");
    setOk("");
    try {
      await api.userKbUpload(file);
      await loadMine();
      setOk("上传成功");
    } catch (err) {
      setError(err.message || "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const onRename = async (row) => {
    const next = window.prompt("重命名文档", row.display_name);
    if (next == null) return;
    const name = next.trim();
    if (!name) return;
    setError("");
    try {
      const res = await api.userKbRename(row.id, name);
      setMyFiles((list) => list.map((f) => (f.id === row.id ? res.data : f)));
      setOk("已重命名");
    } catch (e) {
      setError(e.message || "重命名失败");
    }
  };

  const onRemove = async (row) => {
    if (!window.confirm(`确定删除「${row.display_name}」？`)) return;
    setError("");
    try {
      await api.userKbRemove(row.id);
      setMyFiles((list) => list.filter((f) => f.id !== row.id));
      if (preview?.id === row.id) setPreview(null);
      setOk("已删除");
    } catch (e) {
      setError(e.message || "删除失败");
    }
  };

  const onPreview = async (row) => {
    setError("");
    try {
      const res = await api.userKbDetail(row.id);
      setPreview(res.data);
    } catch (e) {
      setError(e.message || "预览失败");
    }
  };

  return (
    <div className="page-scroll help-page library-page">
      <header className="help-header">
        <div>
          <p className="help-eyebrow">My Knowledge</p>
          <h1>我的知识库</h1>
          <p className="help-lead">
            上传私有文档构建个人知识库，也可以浏览平台公共资料；遇到问题可前往{" "}
            <Link to="/knowledge">帮助与反馈</Link> 提交工单。
          </p>
        </div>
      </header>

      <div className="help-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={mainTab === "mine" ? "on" : ""}
          onClick={() => {
            setMainTab("mine");
            setPreview(null);
            setOk("");
            setError("");
          }}
        >
          我的文档
        </button>
        <button
          type="button"
          role="tab"
          className={mainTab === "public" ? "on" : ""}
          onClick={() => {
            setMainTab("public");
            setPreview(null);
            setOk("");
            setError("");
          }}
        >
          公共文档
        </button>
      </div>

      {error ? <p className="help-err">{error}</p> : null}
      {ok ? <p className="help-ok">{ok}</p> : null}

      {mainTab === "mine" ? (
        <section className="help-card">
          <div className="help-card-head help-card-head-row">
            <div>
              <h2>我的文档</h2>
              <p>文档仅本人访问，可在新建对话时绑定知识库提问。</p>
            </div>
            <label className={`help-btn-primary${uploading ? " disabled" : ""}`}>
              {uploading ? "上传中…" : "上传文档"}
              <input
                type="file"
                accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                hidden
                disabled={uploading}
                onChange={onUpload}
              />
            </label>
          </div>

          {loading ? (
            <p className="help-muted">加载中…</p>
          ) : myFiles.length === 0 ? (
            <div className="library-empty">
              <p>暂无上传文档，点击上传添加你的私有资料。</p>
              <p className="help-muted">支持 txt、pdf、docx；仅本人可访问。</p>
            </div>
          ) : (
            <div className="library-file-list">
              {myFiles.map((f) => (
                <article key={f.id} className="library-file-card">
                  <div className="library-file-main">
                    <span className="library-file-ico">{TYPE_ICON[f.file_type] || "📄"}</span>
                    <div>
                      <strong>{f.display_name}</strong>
                      <p>
                        {String(f.file_type || "").toUpperCase()} · {formatSize(f.size_bytes)} ·{" "}
                        {formatTime(f.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="library-file-actions">
                    <button type="button" className="chip" onClick={() => onPreview(f)}>
                      预览
                    </button>
                    <button type="button" className="chip" onClick={() => onRename(f)}>
                      重命名
                    </button>
                    <button type="button" className="chip danger" onClick={() => onRemove(f)}>
                      删除
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {preview ? (
            <div className="library-preview">
              <div className="library-preview-head">
                <h3>{preview.display_name}</h3>
                <button type="button" className="help-link-btn" onClick={() => setPreview(null)}>
                  关闭
                </button>
              </div>
              <pre>{preview.content || preview.preview || "（无文本内容）"}</pre>
              {preview.file_url ? (
                <a
                  className="help-link-btn"
                  href={resolveAssetUrl(preview.file_url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开原文件
                </a>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="help-card">
          <div className="help-card-head">
            <h2>公共文档</h2>
            <p>平台管理员维护的公共资料，用户不可上传、编辑。</p>
          </div>

          <div className="help-tabs library-subtabs" role="tablist">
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
            <p className="help-muted">加载中…</p>
          ) : publicDocs.length === 0 ? (
            <p className="help-muted">该分类暂无文档。</p>
          ) : (
            <div className="help-faq-list">
              {publicDocs.map((d) => {
                const open = expanded === d.id;
                return (
                  <article key={d.id} className={`help-faq-item${open ? " open" : ""}`}>
                    <button
                      type="button"
                      className="help-faq-q"
                      onClick={() => setExpanded(open ? null : d.id)}
                    >
                      <span>{d.title}</span>
                      <i>{open ? "−" : "+"}</i>
                    </button>
                    {open ? <div className="help-faq-a">{d.content}</div> : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
