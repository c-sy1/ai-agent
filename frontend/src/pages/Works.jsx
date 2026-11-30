import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, resolveAssetUrl } from "../api";

function formatTime(isoOrTs) {
  if (!isoOrTs && isoOrTs !== 0) return "—";
  const d = typeof isoOrTs === "number" ? new Date(isoOrTs * 1000) : new Date(isoOrTs);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function MoreMenu({ open, onClose, onPreview, onDownload, onDelete }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="works-more-menu" ref={ref} role="menu">
      <button type="button" role="menuitem" onClick={onPreview}>
        预览
      </button>
      <button type="button" role="menuitem" onClick={onDownload}>
        下载
      </button>
      <button type="button" role="menuitem" className="danger" onClick={onDelete}>
        删除
      </button>
    </div>
  );
}

export default function Works() {
  const [items, setItems] = useState([]);
  const [kind, setKind] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuId, setMenuId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mutedMap, setMutedMap] = useState({});
  const [batchMode, setBatchMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDownload, setConfirmDownload] = useState(false);
  const [batching, setBatching] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .works({ kind })
      .then((r) => {
        setItems(r.data || []);
        setError("");
        setSelected(new Set());
      })
      .catch((e) => setError(e.message || "加载失败"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [kind]);

  const selectedCount = selected.size;
  const hasSelection = selectedCount > 0;
  const allSelected = useMemo(
    () => items.length > 0 && items.every((it) => selected.has(it.id)),
    [items, selected]
  );

  const selectedItems = () => items.filter((it) => selected.has(it.id));

  const download = (it) => {
    const a = document.createElement("a");
    a.href = resolveAssetUrl(it.url);
    a.download = it.name || "apex-work";
    a.target = "_blank";
    a.rel = "noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const removeOne = async (it) => {
    if (!window.confirm(`确定删除「${it.name}」？`)) return;
    try {
      await api.deleteWork({ kind: it.kind, name: it.name });
      setItems((list) => list.filter((x) => x.id !== it.id));
      if (preview?.id === it.id) setPreview(null);
      setMenuId(null);
    } catch (e) {
      setError(e.message || "删除失败");
    }
  };

  const enterBatch = () => {
    setBatchMode(true);
    setMenuId(null);
    setSelected(new Set());
  };

  const exitBatch = () => {
    setBatchMode(false);
    setSelected(new Set());
    setConfirmDelete(false);
    setConfirmDownload(false);
    setMenuId(null);
  };

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(items.map((it) => it.id)));
  const clearSelect = () => setSelected(new Set());

  const runBatchDownload = async () => {
    const targets = selectedItems();
    if (!targets.length) return;
    setConfirmDownload(false);
    for (const it of targets) {
      download(it);
      await new Promise((r) => setTimeout(r, 350));
    }
  };

  const runBatchDelete = async () => {
    const targets = selectedItems();
    if (!targets.length) return;
    setBatching(true);
    setError("");
    const failed = [];
    for (const it of targets) {
      try {
        await api.deleteWork({ kind: it.kind, name: it.name });
      } catch {
        failed.push(it.name);
      }
    }
    const okIds = new Set(targets.filter((t) => !failed.includes(t.name)).map((t) => t.id));
    setItems((list) => list.filter((x) => !okIds.has(x.id)));
    setSelected(new Set());
    setConfirmDelete(false);
    setBatching(false);
    if (preview && okIds.has(preview.id)) setPreview(null);
    if (failed.length) setError(`部分删除失败：${failed.join("、")}`);
  };

  const toggleMute = (id, videoEl) => {
    if (!videoEl) return;
    const next = !videoEl.muted;
    videoEl.muted = next;
    setMutedMap((m) => ({ ...m, [id]: next }));
  };

  const BatchActions = ({ compact = false }) => (
    <div className={`works-batch-actions${compact ? " compact" : ""}`}>
      {!compact ? (
        <>
          <button type="button" className="works-batch-exit" onClick={exitBatch}>
            退出批量
          </button>
          <span className="works-selected-tip">已选{selectedCount}项</span>
          <button type="button" className="works-batch-select" onClick={allSelected ? clearSelect : selectAll}>
            {allSelected ? "取消全选" : "全选"}
          </button>
        </>
      ) : (
        <span className="works-selected-tip">已选择{selectedCount}个作品</span>
      )}
      <button
        type="button"
        className={`works-batch-dl${!hasSelection ? " is-disabled" : ""}`}
        disabled={!hasSelection}
        onClick={() => setConfirmDownload(true)}
      >
        批量下载
      </button>
      <button
        type="button"
        className={`works-batch-del${!hasSelection || batching ? " is-disabled" : ""}`}
        disabled={!hasSelection || batching}
        onClick={() => setConfirmDelete(true)}
      >
        批量删除
      </button>
    </div>
  );

  return (
    <div className={`page-scroll help-page works-page${batchMode ? " batch-on" : ""}`}>
      <header className="help-header works-header-row">
        <div>
          <p className="help-eyebrow">MY WORKS</p>
          <h1>我的作品</h1>
          <p className="help-lead">生图、修图、视频结果集中在这里，可预览与下载。</p>
        </div>
        {batchMode ? (
          <BatchActions />
        ) : items.length > 0 ? (
          <button type="button" className="works-batch-toggle" onClick={enterBatch}>
            批量管理
          </button>
        ) : null}
      </header>

      <div className="works-toolbar">
        <div className="help-tabs works-tabs" role="tablist">
          {[
            ["all", "全部"],
            ["image", "图片"],
            ["video", "视频"],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              className={kind === k ? "on active" : ""}
              onClick={() => setKind(k)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="help-err">{error}</p> : null}
      {loading ? <p className="help-muted">加载中…</p> : null}

      {!loading && !error && items.length === 0 ? (
        <div className="works-empty help-card">
          <p>暂无作品，前往工具箱生成图片与视频。</p>
          <Link to="/toolbox" className="help-btn-primary">
            去工具箱
          </Link>
        </div>
      ) : null}

      <div className="works-grid">
        {items.map((it) => {
          const url = resolveAssetUrl(it.url);
          const muted = mutedMap[it.id] ?? true;
          const checked = selected.has(it.id);
          return (
            <article key={it.id} className={`works-card${checked ? " selected" : ""}`}>
              <div className="works-media">
                {batchMode ? (
                  <label className="works-check">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(it.id)}
                    />
                  </label>
                ) : null}
                {it.kind === "video" ? (
                  <>
                    <video
                      id={`work-video-${it.id}`}
                      src={url}
                      controls={!batchMode}
                      muted={muted}
                      playsInline
                      preload="metadata"
                    />
                    {!batchMode ? (
                      <button
                        type="button"
                        className="works-volume-btn"
                        title={muted ? "取消静音" : "静音"}
                        onClick={() => {
                          const el = document.getElementById(`work-video-${it.id}`);
                          toggleMute(it.id, el);
                        }}
                      >
                        {muted ? "🔇" : "🔊"}
                      </button>
                    ) : null}
                  </>
                ) : (
                  <img
                    src={url}
                    alt={it.name}
                    loading="lazy"
                    onClick={() => {
                      if (batchMode) toggleSelect(it.id);
                      else setPreview(it);
                    }}
                  />
                )}
                {!batchMode ? (
                  <>
                    <button
                      type="button"
                      className="works-more-btn"
                      aria-label="更多"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuId((id) => (id === it.id ? null : it.id));
                      }}
                    >
                      ⋯
                    </button>
                    <MoreMenu
                      open={menuId === it.id}
                      onClose={() => setMenuId(null)}
                      onPreview={() => {
                        setPreview(it);
                        setMenuId(null);
                      }}
                      onDownload={() => {
                        download(it);
                        setMenuId(null);
                      }}
                      onDelete={() => removeOne(it)}
                    />
                  </>
                ) : null}
              </div>
              <div className="works-meta">
                <span className="works-kind">{it.kind === "video" ? "视频" : "图片"}</span>
                {!batchMode ? (
                  <button type="button" className="works-dl-btn" onClick={() => download(it)}>
                    下载
                  </button>
                ) : null}
              </div>
              <p className="works-time">生成时间：{formatTime(it.created_at || it.mtime)}</p>
            </article>
          );
        })}
      </div>

      {batchMode ? (
        <div className="works-batch-bar">
          <BatchActions compact />
        </div>
      ) : null}

      {confirmDelete ? (
        <div className="works-confirm-mask" role="dialog" aria-modal="true">
          <div className="works-confirm-card">
            <h3>确认删除</h3>
            <p>
              即将删除选中 <b>{selectedCount}</b> 个作品，删除后素材无法恢复，是否继续？
            </p>
            <div className="works-confirm-actions">
              <button
                type="button"
                className="chip"
                disabled={batching}
                onClick={() => setConfirmDelete(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="works-batch-delete"
                disabled={batching}
                onClick={runBatchDelete}
              >
                {batching ? "删除中…" : "确认删除"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDownload ? (
        <div className="works-confirm-mask" role="dialog" aria-modal="true">
          <div className="works-confirm-card">
            <h3>批量下载</h3>
            <p>
              打包下载选中 <b>{selectedCount}</b> 个文件，文件量大时请耐心等待。
            </p>
            <div className="works-confirm-actions">
              <button type="button" className="chip" onClick={() => setConfirmDownload(false)}>
                取消
              </button>
              <button type="button" className="help-btn-primary" onClick={runBatchDownload}>
                开始下载
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {preview ? (
        <div
          className="works-lightbox"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreview(null)}
        >
          <div className="works-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="works-lightbox-close"
              onClick={() => setPreview(null)}
            >
              ×
            </button>
            {preview.kind === "video" ? (
              <video src={resolveAssetUrl(preview.url)} controls autoPlay playsInline />
            ) : (
              <img src={resolveAssetUrl(preview.url)} alt={preview.name} />
            )}
            <div className="works-lightbox-actions">
              <button type="button" className="help-btn-primary" onClick={() => download(preview)}>
                下载
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
