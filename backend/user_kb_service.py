"""用户私有知识库：上传 txt / pdf / docx 并抽取文本。"""
from __future__ import annotations

import re
import uuid
from pathlib import Path

from media_service import GENERATED_ROOT

USER_KB_ROOT = GENERATED_ROOT / "user_kb"
USER_KB_ROOT.mkdir(parents=True, exist_ok=True)

ALLOWED_EXT = {".txt": "txt", ".pdf": "pdf", ".docx": "docx"}
MAX_BYTES = 12 * 1024 * 1024


def user_dir(user_id: int) -> Path:
    d = USER_KB_ROOT / str(user_id)
    d.mkdir(parents=True, exist_ok=True)
    return d


def public_url(user_id: int, filename: str) -> str:
    return f"/generated/user_kb/{user_id}/{filename}"


def safe_display_name(name: str) -> str:
    n = (name or "").strip() or "未命名文档"
    n = re.sub(r'[\\/:*?"<>|]+', "_", n)
    return n[:180]


def detect_type(filename: str) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXT:
        raise ValueError("仅支持 txt、pdf、docx 文件")
    return ALLOWED_EXT[ext]


def extract_text(file_type: str, data: bytes) -> str:
    if file_type == "txt":
        for enc in ("utf-8", "utf-8-sig", "gbk", "gb18030"):
            try:
                return data.decode(enc)
            except UnicodeDecodeError:
                continue
        return data.decode("utf-8", errors="ignore")

    if file_type == "pdf":
        try:
            from io import BytesIO

            from pypdf import PdfReader

            reader = PdfReader(BytesIO(data))
            parts = []
            for page in reader.pages:
                parts.append(page.extract_text() or "")
            return "\n".join(parts).strip()
        except Exception as e:
            raise ValueError(f"PDF 解析失败：{e}") from e

    if file_type == "docx":
        try:
            from io import BytesIO

            from docx import Document

            doc = Document(BytesIO(data))
            return "\n".join(p.text for p in doc.paragraphs if p.text).strip()
        except Exception as e:
            raise ValueError(f"DOCX 解析失败：{e}") from e

    raise ValueError("不支持的文件类型")


def save_user_file(user_id: int, original_name: str, data: bytes) -> dict:
    if not data:
        raise ValueError("文件为空")
    if len(data) > MAX_BYTES:
        raise ValueError("文件请小于 12MB")
    file_type = detect_type(original_name)
    display = safe_display_name(original_name)
    content = extract_text(file_type, data)
    if not content.strip():
        content = f"（未能抽取文本内容，仍可保留原文件：{display}）"
    stem = Path(display).stem[:40] or "doc"
    stem = re.sub(r"\s+", "_", stem)
    stored = f"{stem}_{uuid.uuid4().hex[:10]}.{file_type}"
    path = user_dir(user_id) / stored
    path.write_bytes(data)
    return {
        "filename": stored,
        "display_name": display,
        "file_type": file_type,
        "file_url": public_url(user_id, stored),
        "content_text": content[:200000],
        "size_bytes": len(data),
        "abs_path": path,
    }


def delete_user_file(user_id: int, filename: str) -> None:
    if not filename or ".." in filename or "/" in filename or "\\" in filename:
        return
    path = user_dir(user_id) / filename
    if path.is_file():
        path.unlink(missing_ok=True)
