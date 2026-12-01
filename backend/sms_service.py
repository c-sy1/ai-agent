"""短信：优先阿里云「号码认证·短信认证」(个人实名可用)；否则旧版短信服务；都未配则演示。"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import random
import re
import uuid
from datetime import datetime, timedelta
from urllib.parse import quote

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException
from sqlalchemy.orm import Session

from database import SmsLog, User

load_dotenv()

CODE_TTL = timedelta(minutes=5)
RESEND_GAP = timedelta(seconds=60)
MFA_TTL = timedelta(minutes=30)
MAX_CODE_FAILS = 5

CODE_SCENES = {
    "register": "注册",
    "phone_login": "手机号登录",
    "reset_password": "找回密码",
    "bind_phone": "绑定手机号",
    "change_phone_old": "验证原手机号",
    "change_phone_new": "绑定新手机号",
    "pay_confirm": "支付下单确认",
    "admin_mfa": "管理员二次验证",
}

NOTICE_SCENES = {
    "vip_opened": "会员开通",
    "remote_login": "异地登录",
    "phone_changed": "手机号变更",
    "admin_risk": "高危操作",
    "system_alert": "系统告警",
}

_last_attack_alert: datetime | None = None


def _reload_sms_env() -> None:
    load_dotenv(override=True)


def _ak_pair() -> tuple[str, str]:
    """号码认证可与短信服务共用 AccessKey；优先读 PNVS_*。"""
    _reload_sms_env()
    ak = (os.getenv("PNVS_ACCESS_KEY_ID") or os.getenv("SMS_ACCESS_KEY_ID") or "").strip()
    sk = (os.getenv("PNVS_ACCESS_KEY_SECRET") or os.getenv("SMS_ACCESS_KEY_SECRET") or "").strip()
    return ak, sk


def pnvs_configured() -> bool:
    """号码认证·短信认证：个人实名可用，赠送签名+模板。"""
    ak, sk = _ak_pair()
    sign = (os.getenv("PNVS_SIGN_NAME") or "").strip()
    tpl = (os.getenv("PNVS_TEMPLATE_CODE") or "").strip()
    return bool(ak and sk and sign and tpl)


def dysms_configured() -> bool:
    """传统短信服务：通常要企业资质。"""
    _reload_sms_env()
    return bool(
        (os.getenv("SMS_ACCESS_KEY_ID") or "").strip()
        and (os.getenv("SMS_ACCESS_KEY_SECRET") or "").strip()
        and (os.getenv("SMS_SIGN_NAME") or "").strip()
        and (os.getenv("SMS_TEMPLATE_CODE") or "").strip()
    )


def sms_configured() -> bool:
    return pnvs_configured() or dysms_configured()


def sms_demo_mode() -> bool:
    """仅当 SMS_DEMO=true，或未显式关闭且未配置网关时，走演示。
    SMS_DEMO=false 且未配齐 PNVS/短信密钥时不回落演示，发送时会报错提示配置。"""
    _reload_sms_env()
    flag = (os.getenv("SMS_DEMO") or "").strip().lower()
    if flag in ("1", "true", "yes", "on"):
        return True
    if flag in ("0", "false", "no", "off"):
        return False
    return not sms_configured()


def sms_provider() -> str:
    if sms_demo_mode():
        return "demo"
    if pnvs_configured():
        return "pnvs"
    if dysms_configured():
        return "aliyun"
    return "demo"


def _percent_encode(value: str) -> str:
    return quote(str(value), safe="~")


def _aliyun_sign(params: dict, secret: str) -> str:
    items = sorted((k, v) for k, v in params.items() if k != "Signature")
    canonical = "&".join(f"{_percent_encode(k)}={_percent_encode(v)}" for k, v in items)
    string_to_sign = f"GET&{_percent_encode('/')}&{_percent_encode(canonical)}"
    key = (secret + "&").encode("utf-8")
    digest = hmac.new(key, string_to_sign.encode("utf-8"), hashlib.sha1).digest()
    return base64.b64encode(digest).decode("utf-8")


def _aliyun_rpc_get(host: str, params: dict) -> dict:
    ak, sk = _ak_pair()
    if not (ak and sk):
        raise HTTPException(status_code=503, detail="未配置阿里云 AccessKey")
    base = {
        "SignatureMethod": "HMAC-SHA1",
        "SignatureNonce": uuid.uuid4().hex,
        "SignatureVersion": "1.0",
        "AccessKeyId": ak,
        "Timestamp": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "Format": "JSON",
        **params,
    }
    base["Signature"] = _aliyun_sign(base, sk)
    url = f"https://{host}/?" + "&".join(
        f"{_percent_encode(k)}={_percent_encode(v)}" for k, v in base.items()
    )
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(url)
            return resp.json()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"短信网关请求失败：{e}") from e


def _pnvs_template_for_scene(scene: str) -> str:
    """按场景选用系统赠送模板 CODE。
    官方：100001登录 100002改绑 100003重置密码 100004绑新号 100005验证绑定。
    """
    _reload_sms_env()
    default = (os.getenv("PNVS_TEMPLATE_CODE") or "100001").strip()
    mapping = {
        "phone_login": os.getenv("PNVS_TEMPLATE_LOGIN") or default,
        "register": os.getenv("PNVS_TEMPLATE_LOGIN") or default,
        "bind_phone": os.getenv("PNVS_TEMPLATE_BIND") or "100004",
        "change_phone_new": os.getenv("PNVS_TEMPLATE_BIND") or "100004",
        "change_phone_old": os.getenv("PNVS_TEMPLATE_VERIFY")
        or os.getenv("PNVS_TEMPLATE_CHANGE")
        or "100005",
        "admin_mfa": os.getenv("PNVS_TEMPLATE_VERIFY") or "100005",
        "reset_password": os.getenv("PNVS_TEMPLATE_RESET") or "100003",
        "pay_confirm": os.getenv("PNVS_TEMPLATE_PAY") or "100005",
    }
    return (mapping.get(scene) or default).strip() or "100001"


def _send_pnvs_verify_code(phone: str, *, scene: str) -> str:
    """发送号码认证验证码；返回系统生成的验证码（若接口回传），否则空串。"""
    _reload_sms_env()
    sign_name = (os.getenv("PNVS_SIGN_NAME") or "").strip()
    template_code = _pnvs_template_for_scene(scene or "phone_login")
    scheme = (os.getenv("PNVS_SCHEME_NAME") or "").strip()
    code_len = max(4, min(8, int(os.getenv("PNVS_CODE_LENGTH") or "6")))
    valid_sec = max(60, int(os.getenv("PNVS_VALID_TIME") or "300"))

    # 赠送模板通常含 code / min；用 ##code## 让阿里云生成并可 CheckSmsVerifyCode
    template_param = json.dumps({"code": "##code##", "min": str(max(1, valid_sec // 60))}, ensure_ascii=False)
    params = {
        "Action": "SendSmsVerifyCode",
        "Version": "2017-05-25",
        "RegionId": (os.getenv("PNVS_REGION_ID") or os.getenv("SMS_REGION_ID") or "cn-hangzhou").strip(),
        "PhoneNumber": phone,
        "SignName": sign_name,
        "TemplateCode": template_code,
        "TemplateParam": template_param,
        "CodeLength": str(code_len),
        "CodeType": "1",
        "ValidTime": str(valid_sec),
        "Interval": "60",
        "DuplicatePolicy": "1",
        "ReturnVerifyCode": "true",
        "CountryCode": "86",
        "OutId": (scene or "login")[:64],
    }
    if scheme:
        params["SchemeName"] = scheme[:20]

    data = _aliyun_rpc_get("dypnsapi.aliyuncs.com", params)
    code = str(data.get("Code") or "")
    if code != "OK":
        msg = data.get("Message") or code or "发送失败"
        hint = ""
        if "签名" in str(msg) or "模版" in str(msg) or "模板" in str(msg):
            hint = (
                f"（当前 SignName={sign_name!r} TemplateCode={template_code!r}；"
                "请到号码认证控制台复制最新赠送签名，旧签名「阿里云」等已停用）"
            )
        raise HTTPException(status_code=502, detail=f"短信认证发送失败：{msg}{hint}")
    model = data.get("Model") or {}
    if isinstance(model, dict):
        return str(model.get("VerifyCode") or "").strip()
    return ""


def _check_pnvs_verify_code(phone: str, code: str, *, scene: str) -> bool:
    _reload_sms_env()
    scheme = (os.getenv("PNVS_SCHEME_NAME") or "").strip()
    params = {
        "Action": "CheckSmsVerifyCode",
        "Version": "2017-05-25",
        "RegionId": (os.getenv("PNVS_REGION_ID") or os.getenv("SMS_REGION_ID") or "cn-hangzhou").strip(),
        "PhoneNumber": phone,
        "VerifyCode": code,
        "CountryCode": "86",
        "OutId": (scene or "login")[:64],
        "CaseAuthPolicy": "1",
    }
    if scheme:
        params["SchemeName"] = scheme[:20]
    data = _aliyun_rpc_get("dypnsapi.aliyuncs.com", params)
    if str(data.get("Code") or "") != "OK":
        msg = data.get("Message") or data.get("Code") or "核验失败"
        raise HTTPException(status_code=502, detail=f"短信认证核验失败：{msg}")
    model = data.get("Model") or {}
    result = ""
    if isinstance(model, dict):
        result = str(model.get("VerifyResult") or "").upper()
    return result == "PASS"


def _send_aliyun_sms(phone: str, template_code: str, template_param: dict) -> None:
    """传统短信服务 SendSms（需企业资质）。"""
    _reload_sms_env()
    access_key = (os.getenv("SMS_ACCESS_KEY_ID") or "").strip()
    access_secret = (os.getenv("SMS_ACCESS_KEY_SECRET") or "").strip()
    sign_name = (os.getenv("SMS_SIGN_NAME") or "").strip()
    if not (access_key and access_secret and sign_name and template_code):
        raise HTTPException(status_code=503, detail="短信服务未配置完整，请检查 .env")

    params = {
        "Action": "SendSms",
        "Version": "2017-05-25",
        "RegionId": (os.getenv("SMS_REGION_ID") or "cn-hangzhou").strip(),
        "PhoneNumbers": phone,
        "SignName": sign_name,
        "TemplateCode": template_code,
        "TemplateParam": json.dumps(template_param, ensure_ascii=False),
    }
    # 使用独立 AK（传统短信）
    _reload_sms_env()
    raw_ak = (os.getenv("SMS_ACCESS_KEY_ID") or "").strip()
    raw_sk = (os.getenv("SMS_ACCESS_KEY_SECRET") or "").strip()
    base = {
        "SignatureMethod": "HMAC-SHA1",
        "SignatureNonce": uuid.uuid4().hex,
        "SignatureVersion": "1.0",
        "AccessKeyId": raw_ak,
        "Timestamp": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "Format": "JSON",
        **params,
    }
    base["Signature"] = _aliyun_sign(base, raw_sk)
    url = "https://dysmsapi.aliyuncs.com/?" + "&".join(
        f"{_percent_encode(k)}={_percent_encode(v)}" for k, v in base.items()
    )
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(url)
            data = resp.json()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"短信网关请求失败：{e}") from e

    code = str(data.get("Code") or "")
    if code != "OK":
        msg = data.get("Message") or code or "发送失败"
        raise HTTPException(status_code=502, detail=f"短信发送失败：{msg}")


def _dispatch_sms(phone: str, *, kind: str, code: str = "", content: str = "", scene: str = "") -> str:
    """返回可能由网关生成的验证码。"""
    if sms_demo_mode():
        return code
    if kind == "code":
        if pnvs_configured():
            return _send_pnvs_verify_code(phone, scene=scene or "phone_login")
        if dysms_configured():
            tpl = (os.getenv("SMS_TEMPLATE_CODE") or "").strip()
            key = (os.getenv("SMS_TEMPLATE_PARAM_KEY") or "code").strip() or "code"
            _send_aliyun_sms(phone, tpl, {key: code})
            return code
        raise HTTPException(
            status_code=503,
            detail="短信未配置：请在 backend/.env 填写 PNVS_ACCESS_KEY_ID/SECRET、PNVS_SIGN_NAME、PNVS_TEMPLATE_CODE（控制台赠送签名+模板，登录常用 100001）",
        )

    tpl = (os.getenv("SMS_NOTICE_TEMPLATE_CODE") or "").strip()
    if not tpl or not dysms_configured():
        return ""
    key = (os.getenv("SMS_NOTICE_PARAM_KEY") or "content").strip() or "content"
    _send_aliyun_sms(phone, tpl, {key: (content or "")[:40]})
    return ""


def normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if digits.startswith("86") and len(digits) == 13:
        digits = digits[2:]
    if not re.fullmatch(r"1\d{10}", digits):
        raise HTTPException(status_code=400, detail="请填写 11 位中国大陆手机号")
    return digits


def mask_phone(phone: str | None) -> str:
    p = (phone or "").strip()
    if len(p) < 7:
        return ""
    return f"{p[:3]}****{p[-4:]}"


def _now() -> datetime:
    return datetime.utcnow()


def _latest_code(db: Session, phone: str, scene: str) -> SmsLog | None:
    return (
        db.query(SmsLog)
        .filter(SmsLog.phone == phone, SmsLog.scene == scene, SmsLog.kind == "code")
        .order_by(SmsLog.id.desc())
        .first()
    )


def send_code(db: Session, phone: str, scene: str, user_id: int | None = None) -> dict:
    if scene not in CODE_SCENES:
        raise HTTPException(status_code=400, detail="不支持的验证码场景")
    phone = normalize_phone(phone)
    prev = _latest_code(db, phone, scene)
    if prev and prev.created_at and _now() - prev.created_at < RESEND_GAP and int(prev.used or 0) == 0:
        raise HTTPException(status_code=429, detail="验证码已发送，请 60 秒后再试")

    local_code = f"{random.randint(0, 999999):06d}"
    label = CODE_SCENES[scene]
    content = f"【Apex AI】验证码已发送，5 分钟内有效，用于{label}。"
    row = SmsLog(
        phone=phone,
        user_id=user_id,
        kind="code",
        scene=scene,
        content=content,
        code=local_code,
        used=0,
        fail_count=0,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    try:
        gateway_code = _dispatch_sms(phone, kind="code", code=local_code, scene=scene)
        if gateway_code:
            row.code = gateway_code
            db.commit()
    except HTTPException:
        row.used = 1
        db.commit()
        raise

    provider = sms_provider()
    data = {
        "phone": mask_phone(phone),
        "scene": scene,
        "kind": "code",
        "demo": provider == "demo",
        "provider": provider,
    }
    if provider == "demo":
        data["demo_code"] = row.code
    return data


def send_notice(
    db: Session,
    phone: str,
    scene: str,
    content: str,
    user_id: int | None = None,
) -> None:
    if scene not in NOTICE_SCENES:
        scene = "system_alert"
    phone = (phone or "").strip()
    text = content.strip()
    if not text.startswith("【"):
        text = f"【Apex AI】{text}"
    row = SmsLog(
        phone=phone,
        user_id=user_id,
        kind="notice",
        scene=scene,
        content=text[:500],
        code="",
        used=1,
    )
    db.add(row)
    db.commit()
    if phone and re.fullmatch(r"1\d{10}", phone):
        try:
            _dispatch_sms(phone, kind="notice", content=text)
        except HTTPException:
            pass


def verify_code(db: Session, phone: str, scene: str, code: str) -> None:
    phone = normalize_phone(phone)
    submitted = (code or "").strip()
    if not re.fullmatch(r"\d{4,8}", submitted):
        raise HTTPException(status_code=400, detail="请输入短信验证码")

    # 号码认证：优先走阿里云核验（系统生成码）
    if not sms_demo_mode() and pnvs_configured():
        row = _latest_code(db, phone, scene)
        if row is None or int(row.used or 0) == 1:
            raise HTTPException(status_code=400, detail="请先获取短信验证码")
        if row.created_at and _now() - row.created_at > CODE_TTL:
            row.used = 1
            db.commit()
            raise HTTPException(status_code=400, detail="验证码已过期，请重新获取")
        if int(row.fail_count or 0) >= MAX_CODE_FAILS:
            row.used = 1
            db.commit()
            raise HTTPException(status_code=400, detail="验证码错误次数过多，请重新获取")
        try:
            ok = _check_pnvs_verify_code(phone, submitted, scene=scene)
        except HTTPException:
            row.fail_count = int(row.fail_count or 0) + 1
            db.commit()
            raise
        if not ok:
            # 兼容：若接口回传了 VerifyCode 存本地，也允许本地比对
            if row.code and row.code == submitted:
                ok = True
            else:
                row.fail_count = int(row.fail_count or 0) + 1
                db.commit()
                raise HTTPException(status_code=400, detail="验证码不正确")
        row.used = 1
        db.commit()
        return

    row = _latest_code(db, phone, scene)
    if row is None or int(row.used or 0) == 1:
        raise HTTPException(status_code=400, detail="请先获取短信验证码")
    if row.created_at and _now() - row.created_at > CODE_TTL:
        row.used = 1
        db.commit()
        raise HTTPException(status_code=400, detail="验证码已过期，请重新获取")
    if int(row.fail_count or 0) >= MAX_CODE_FAILS:
        row.used = 1
        db.commit()
        raise HTTPException(status_code=400, detail="验证码错误次数过多，请重新获取")
    if row.code != submitted:
        row.fail_count = int(row.fail_count or 0) + 1
        db.commit()
        raise HTTPException(status_code=400, detail="验证码不正确")
    row.used = 1
    db.commit()


def assert_phone_free(db: Session, phone: str, except_user_id: int | None = None) -> str:
    phone = normalize_phone(phone)
    owner = db.query(User).filter(User.phone == phone).first()
    if owner is not None and (except_user_id is None or int(owner.id) != int(except_user_id)):
        raise HTTPException(status_code=400, detail="该手机号已绑定其他账号")
    return phone


def user_by_phone(db: Session, phone: str) -> User | None:
    """按手机号找账号：优先 phone 字段；若无绑定则兼容「用户名就是手机号」的老数据。"""
    p = normalize_phone(phone)
    user = db.query(User).filter(User.phone == p).first()
    if user is not None:
        return user
    # 兼容：注册时把手机号当用户名，但 phone 列为空
    user = db.query(User).filter(User.username == p).first()
    if user is not None and not (getattr(user, "phone", None) or "").strip():
        user.phone = p
        db.add(user)
        db.commit()
        db.refresh(user)
        return user
    return None


def notify_user(db: Session, user: User | None, scene: str, content: str) -> None:
    if user is None:
        return
    phone = (getattr(user, "phone", None) or "").strip()
    if not phone:
        return
    send_notice(db, phone, scene, content, user_id=user.id)


def notify_admins(db: Session, scene: str, content: str) -> int:
    admins = db.query(User).filter(User.is_admin == 1).all()
    sent = 0
    for admin in admins:
        phone = (getattr(admin, "phone", None) or "").strip()
        if not phone:
            continue
        send_notice(db, phone, scene, content, user_id=admin.id)
        sent += 1
    if sent == 0:
        send_notice(db, "", scene, content, user_id=None)
    return sent


def notify_vip_opened(db: Session, user: User, package_name: str, days: int) -> None:
    notify_user(
        db,
        user,
        "vip_opened",
        f"会员开通提醒：{package_name} 已生效，有效期 {int(days)} 天。",
    )


def notify_admin_risk(db: Session, admin: User, action: str) -> None:
    who = admin.username or str(admin.id)
    notify_admins(db, "admin_risk", f"高危操作提醒：管理员 {who} 执行了「{action}」。")


def note_remote_login(db: Session, user: User, ip: str | None) -> None:
    current = (ip or "").strip()
    previous = (getattr(user, "last_login_ip", None) or "").strip()
    if previous and current and previous != current:
        notify_user(
            db,
            user,
            "remote_login",
            f"异地登录告警：你的账号刚从新地址 {current} 登录（上次 {previous}）。如非本人操作，请尽快修改密码。",
        )
    user.last_login_ip = current[:64]
    db.commit()


def alert_login_attack(db: Session, ip: str | None) -> None:
    global _last_attack_alert
    now = _now()
    if _last_attack_alert and now - _last_attack_alert < timedelta(minutes=10):
        return
    _last_attack_alert = now
    notify_admins(
        db,
        "system_alert",
        f"【系统告警】检测到来自 {ip or '未知地址'} 的高频登录攻击，请尽快查看后台日志。",
    )


def mfa_active(user: User) -> bool:
    until = getattr(user, "admin_mfa_until", None)
    return until is not None and until > _now()


def grant_admin_mfa(db: Session, user: User) -> datetime:
    until = _now() + MFA_TTL
    user.admin_mfa_until = until
    db.commit()
    return until
