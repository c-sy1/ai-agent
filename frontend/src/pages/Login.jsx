import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, clearSession, setSession } from "../api";

const PHONE_RE = /^1\d{10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TERMS_TEXT = `欢迎使用 Apex AI。

一、服务说明
Apex AI 提供 AI 对话、工具与会员等服务。请合法合规使用，勿用于违法违规用途。

二、账号安全
请妥善保管账号与验证码。因保管不善导致的损失由用户自行承担。

三、会员与付费
虚拟服务一经开通，除法律规定或平台另行说明外，原则上不支持无理由退款。

四、免责声明
AI 生成内容仅供参考，不构成专业建议。请您自行判断并承担责任。`;

const PRIVACY_TEXT = `Apex AI 重视您的隐私。

一、我们收集的信息
注册与登录时可能收集手机号、邮箱、用户名；使用服务时可能记录对话与操作日志。

二、用途
用于账号认证、安全风控、服务改进与客服支持。

三、存储与保护
我们采取合理安全措施保护数据，并仅在必要期限内保留。

四、第三方
短信等能力可能由阿里云等服务商提供，我们仅传输完成服务所必需的信息。

五、您的权利
您可申请查询、更正或注销账号相关信息（法律法规另有规定除外）。`;

function saveAuthSession(data) {
  setSession({
    user_id: data.user_id,
    username: data.username,
    nickname: data.nickname || data.username,
    email: data.email,
    is_vip: data.is_vip,
    is_admin: data.is_admin,
    phone: data.phone || "",
    vip_expire_at: data.vip_expire_at,
    access_token: data.access_token,
    token_type: data.token_type || "Bearer",
  });
}

function FieldError({ msg }) {
  if (!msg) return null;
  return <p className="field-hint-error">{msg}</p>;
}

function EyeIcon({ off = false }) {
  if (off) {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 4.8c5 0 8.5 4.3 9.8 6.2a1.2 1.2 0 0 1 0 1.4c-.5.8-1.5 2.1-2.9 3.3M6.1 6.1C4.4 7.4 3.2 9 2.2 10.4a1.2 1.2 0 0 0 0 1.4C3.5 13.7 7 18 12 18c1.3 0 2.5-.3 3.6-.7"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.2 11.3C3.5 9.3 7 5 12 5s8.5 4.3 9.8 6.3a1.2 1.2 0 0 1 0 1.4C20.5 14.7 17 19 12 19s-8.5-4.3-9.8-6.3a1.2 1.2 0 0 1 0-1.4Z"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function PasswordInput({ name, value, onChange, placeholder, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pwd-wrap">
      <input
        name={name}
        type={show ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <button
        type="button"
        className="pwd-eye"
        aria-label={show ? "隐藏密码" : "显示密码"}
        onClick={() => setShow((v) => !v)}
      >
        <EyeIcon off={show} />
      </button>
    </div>
  );
}

function LegalModal({ kind, onClose }) {
  if (!kind) return null;
  const title = kind === "terms" ? "用户协议" : "隐私政策";
  const body = kind === "terms" ? TERMS_TEXT : PRIVACY_TEXT;
  return (
    <div className="auth-modal-mask" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="auth-modal" onClick={(e) => e.stopPropagation()}>
        <header className="auth-modal-head">
          <h3>{title}</h3>
          <button type="button" className="linkish" onClick={onClose}>
            关闭
          </button>
        </header>
        <div className="auth-modal-body">
          {body.split("\n").map((line, i) => (
            <p key={i}>{line || "\u00A0"}</p>
          ))}
        </div>
      </div>
    </div>
  );
}

function useCountdown(seconds = 60) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return {
    left,
    active: left > 0,
    start: () => setLeft(seconds),
    label: left > 0 ? `${left}s` : "获取验证码",
  };
}

export default function Login({ portal = "user" }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdminPortal = portal === "admin";
  const initialPanel =
    !isAdminPortal && searchParams.get("tab") === "register" ? "register" : "login";
  const [panel, setPanel] = useState(initialPanel); // login | register
  const [loginWay, setLoginWay] = useState("password"); // password | email | phone
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [agree, setAgree] = useState(false);
  const [legal, setLegal] = useState(null);
  const [formError, setFormError] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [fieldErr, setFieldErr] = useState({});
  const [form, setForm] = useState({
    account: "",
    email: "",
    phone: "",
    nickname: "",
    password: "",
    password2: "",
    email_code: "",
    sms_code: "",
  });

  const emailCd = useCountdown(60);
  const smsCd = useCountdown(60);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setFormError("");
    setFieldErr((fe) => ({ ...fe, [name]: "" }));
  };

  const enterAfterAuth = (data) => {
    if (isAdminPortal) {
      if (!data.is_admin) {
        clearSession();
        setFormError("此账号不是管理员，请使用用户端登录");
        return false;
      }
      saveAuthSession(data);
      navigate("/admin", { replace: true });
      return true;
    }
    if (data.is_admin) {
      clearSession();
      setFormError("管理员请使用管理端登录：/admin/login");
      return false;
    }
    saveAuthSession(data);
    navigate("/", { replace: true });
    return true;
  };

  const validateLive = useMemo(() => {
    const errs = {};
    if (isAdminPortal) {
      if (!form.account.trim()) errs.account = "请输入管理员账号";
      if (form.password.length < 6) errs.password = "密码至少 6 位";
      return errs;
    }
    if (panel === "login" && loginWay === "password") {
      if (!form.account.trim()) errs.account = "请输入手机号或用户名";
      if (form.password.length < 6) errs.password = "密码至少 6 位";
    }
    if (panel === "login" && loginWay === "email") {
      if (!EMAIL_RE.test(form.email.trim())) errs.email = "请输入正确邮箱";
      if (!/^\d{4,8}$/.test(form.email_code.trim())) errs.email_code = "请输入验证码";
    }
    if (panel === "login" && loginWay === "phone") {
      if (!PHONE_RE.test(form.phone.trim())) errs.phone = "请输入 11 位手机号";
      if (!/^\d{4,8}$/.test(form.sms_code.trim())) errs.sms_code = "请输入短信验证码";
    }
    if (panel === "register") {
      if (!PHONE_RE.test(form.phone.trim())) errs.phone = "请输入 11 位手机号";
      if (!/^\d{4,8}$/.test(form.sms_code.trim())) errs.sms_code = "请输入短信验证码";
      if (!form.nickname.trim()) errs.nickname = "请设置昵称";
      else if (form.nickname.trim().length > 20) errs.nickname = "昵称不超过 20 字";
      if (form.password.length < 6) errs.password = "密码至少 6 位";
      if (form.password2 !== form.password) errs.password2 = "两次密码不一致";
      if (!agree) errs.agree = "请先勾选用户协议";
    }
    return errs;
  }, [form, panel, loginWay, agree, isAdminPortal]);

  const canSubmit = Object.keys(validateLive).length === 0 && !loading;

  const blurValidate = (name) => {
    if (validateLive[name]) setFieldErr((fe) => ({ ...fe, [name]: validateLive[name] }));
  };

  const sendEmailCode = async () => {
    setFormError("");
    setDemoCode("");
    const email = form.email.trim();
    if (!EMAIL_RE.test(email)) {
      setFieldErr((fe) => ({ ...fe, email: "请输入正确邮箱" }));
      return;
    }
    setSending(true);
    try {
      const res = await api.sendEmailCode({ email, scene: "email_login" });
      emailCd.start();
      if (res.data?.demo && res.data?.demo_code) setDemoCode(res.data.demo_code);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSending(false);
    }
  };

  const sendSms = async (scene) => {
    setFormError("");
    setDemoCode("");
    const phone = form.phone.trim();
    if (!PHONE_RE.test(phone)) {
      setFieldErr((fe) => ({ ...fe, phone: "请输入 11 位手机号" }));
      return;
    }
    setSending(true);
    try {
      const res = await api.sendSms({ phone, scene });
      smsCd.start();
      if (res.data?.demo && res.data?.demo_code) setDemoCode(res.data.demo_code);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSending(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setFieldErr(validateLive);
    if (Object.keys(validateLive).length) return;
    setLoading(true);
    setFormError("");
    try {
      if (isAdminPortal || (panel === "login" && loginWay === "password")) {
        const res = await api.login({
          username: form.account.trim(),
          password: form.password,
        });
        enterAfterAuth(res.data);
        return;
      }
      if (panel === "login" && loginWay === "email") {
        const res = await api.loginEmail({
          email: form.email.trim(),
          email_code: form.email_code.trim(),
        });
        enterAfterAuth(res.data);
        return;
      }
      if (panel === "login" && loginWay === "phone") {
        const res = await api.loginPhone({
          phone: form.phone.trim(),
          sms_code: form.sms_code.trim(),
        });
        enterAfterAuth(res.data);
        return;
      }
      if (panel === "register") {
        const nick = form.nickname.trim();
        const res = await api.register({
          phone: form.phone.trim(),
          sms_code: form.sms_code.trim(),
          password: form.password,
          nickname: nick || `用户${form.phone.trim().slice(-4)}`,
        });
        enterAfterAuth(res.data);
      }
    } catch (err) {
      setFormError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const subtitle = isAdminPortal
    ? "管理端登录"
    : panel === "register"
      ? "用户注册"
      : "用户登录";

  const AgreementLinks = () => (
    <>
      <button type="button" className="legal-link" onClick={() => setLegal("terms")}>
        《用户协议》
      </button>
      <button type="button" className="legal-link" onClick={() => setLegal("privacy")}>
        《隐私政策》
      </button>
    </>
  );

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo" aria-hidden="true">
            <svg className="auth-logo-bot" viewBox="0 0 64 64" width="34" height="34">
              <circle cx="32" cy="34" r="18" fill="#fff" opacity="0.95" />
              <rect x="22" y="28" width="20" height="14" rx="7" fill="#6c5ce7" />
              <circle cx="27.5" cy="35" r="2.2" fill="#fff" />
              <circle cx="36.5" cy="35" r="2.2" fill="#fff" />
              <path d="M32 16v6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="32" cy="14" r="3" fill="#fff" />
              <path d="M18 34h4M42 34h4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </div>
          <h1>{isAdminPortal ? "Apex AI 管理端" : "Apex AI"}</h1>
          <p>{subtitle}</p>
        </div>

        {!isAdminPortal && (
          <div className="auth-tabs">
            <button
              type="button"
              className={panel === "login" ? "active" : ""}
              onClick={() => {
                setPanel("login");
                setSearchParams({}, { replace: true });
                setFormError("");
                setFieldErr({});
                setDemoCode("");
              }}
            >
              登录
            </button>
            <button
              type="button"
              className={panel === "register" ? "active" : ""}
              onClick={() => {
                setPanel("register");
                setSearchParams({ tab: "register" }, { replace: true });
                setFormError("");
                setFieldErr({});
                setDemoCode("");
              }}
            >
              注册
            </button>
          </div>
        )}

        {!isAdminPortal && panel === "login" && (
          <div className="auth-ways">
            {[
              ["password", "账号密码"],
              ["email", "邮箱验证码"],
              ["phone", "手机验证码"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={loginWay === key ? "active" : ""}
                onClick={() => {
                  setLoginWay(key);
                  setFormError("");
                  setFieldErr({});
                  setDemoCode("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <form className="auth-form" onSubmit={submit} noValidate>
          {(isAdminPortal || (panel === "login" && loginWay === "password")) && (
            <>
              <div className="form-field">
                <label>{isAdminPortal ? "管理员账号" : "账号"}</label>
                <input
                  name="account"
                  value={form.account}
                  onChange={onChange}
                  onBlur={() => blurValidate("account")}
                  placeholder={isAdminPortal ? "管理员账号" : "手机号 / 用户名"}
                  autoComplete="username"
                />
                <FieldError msg={fieldErr.account} />
              </div>
              <div className="form-field">
                <label>密码</label>
                <PasswordInput
                  name="password"
                  value={form.password}
                  onChange={onChange}
                  placeholder="请输入密码"
                  autoComplete="current-password"
                />
                <FieldError msg={fieldErr.password} />
              </div>
              {!isAdminPortal && (
                <div className="auth-links">
                  <Link to="/forgot-password" className="linkish">
                    忘记密码？
                  </Link>
                </div>
              )}
            </>
          )}

          {panel === "login" && loginWay === "email" && !isAdminPortal && (
            <>
              <div className="form-field">
                <label>邮箱</label>
                <div className="sms-inline">
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={onChange}
                    onBlur={() => blurValidate("email")}
                    placeholder="请输入邮箱"
                    autoComplete="email"
                  />
                  <button
                    type="button"
                    className="code-btn"
                    disabled={sending || emailCd.active || !EMAIL_RE.test(form.email.trim())}
                    onClick={sendEmailCode}
                  >
                    {emailCd.label}
                  </button>
                </div>
                <FieldError msg={fieldErr.email} />
              </div>
              <div className="form-field">
                <label>邮箱验证码</label>
                <input
                  name="email_code"
                  inputMode="numeric"
                  maxLength={8}
                  value={form.email_code}
                  onChange={onChange}
                  onBlur={() => blurValidate("email_code")}
                  placeholder="请输入验证码"
                />
                <FieldError msg={fieldErr.email_code} />
              </div>
            </>
          )}

          {panel === "login" && loginWay === "phone" && !isAdminPortal && (
            <>
              <div className="form-field">
                <label>手机号</label>
                <div className="sms-inline">
                  <input
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={form.phone}
                    onChange={onChange}
                    onBlur={() => blurValidate("phone")}
                    placeholder="11 位手机号"
                    autoComplete="tel"
                  />
                  <button
                    type="button"
                    className="code-btn"
                    disabled={sending || smsCd.active || !PHONE_RE.test(form.phone.trim())}
                    onClick={() => sendSms("phone_login")}
                  >
                    {smsCd.label}
                  </button>
                </div>
                <FieldError msg={fieldErr.phone} />
              </div>
              <div className="form-field">
                <label>短信验证码</label>
                <input
                  name="sms_code"
                  inputMode="numeric"
                  maxLength={8}
                  value={form.sms_code}
                  onChange={onChange}
                  onBlur={() => blurValidate("sms_code")}
                  placeholder="请输入短信验证码"
                />
                <FieldError msg={fieldErr.sms_code} />
              </div>
            </>
          )}

          {panel === "register" && !isAdminPortal && (
            <>
              <div className="form-field">
                <label>昵称</label>
                <input
                  name="nickname"
                  maxLength={20}
                  value={form.nickname}
                  onChange={onChange}
                  onBlur={() => blurValidate("nickname")}
                  placeholder="请输入你的昵称"
                  autoComplete="nickname"
                />
                <FieldError msg={fieldErr.nickname} />
              </div>
              <div className="form-field">
                <label>手机号</label>
                <div className="sms-inline">
                  <input
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={form.phone}
                    onChange={onChange}
                    onBlur={() => blurValidate("phone")}
                    placeholder="11位手机号"
                    autoComplete="tel"
                  />
                  <button
                    type="button"
                    className="code-btn"
                    disabled={sending || smsCd.active || !PHONE_RE.test(form.phone.trim())}
                    onClick={() => sendSms("register")}
                  >
                    {smsCd.label}
                  </button>
                </div>
                <FieldError msg={fieldErr.phone} />
              </div>
              <div className="form-field">
                <label>短信验证码</label>
                <input
                  name="sms_code"
                  inputMode="numeric"
                  maxLength={8}
                  value={form.sms_code}
                  onChange={onChange}
                  onBlur={() => blurValidate("sms_code")}
                  placeholder="请输入短信验证码"
                />
                <FieldError msg={fieldErr.sms_code} />
              </div>
              <div className="form-field">
                <label>设置密码</label>
                <PasswordInput
                  name="password"
                  value={form.password}
                  onChange={onChange}
                  placeholder="至少6位"
                  autoComplete="new-password"
                />
                <FieldError msg={fieldErr.password} />
              </div>
              <div className="form-field">
                <label>确认密码</label>
                <PasswordInput
                  name="password2"
                  value={form.password2}
                  onChange={onChange}
                  placeholder="再次输入密码"
                  autoComplete="new-password"
                />
                <FieldError msg={fieldErr.password2} />
              </div>
              <label className="agree-row">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => {
                    setAgree(e.target.checked);
                    setFieldErr((fe) => ({ ...fe, agree: "" }));
                  }}
                />
                <span>
                  我已阅读并同意
                  <AgreementLinks />
                </span>
              </label>
              <FieldError msg={fieldErr.agree} />
            </>
          )}

          {demoCode && <div className="demo-code">演示通道验证码：{demoCode}</div>}
          {formError && <p className="form-error soft">{formError}</p>}

          <button type="submit" className="btn-primary auth-submit" disabled={!canSubmit}>
            {loading
              ? "请稍候…"
              : isAdminPortal
                ? "登录"
                : panel === "register"
                  ? "注册"
                  : loginWay === "password"
                    ? "账号密码登录"
                    : loginWay === "email"
                      ? "邮箱验证码登录"
                      : "验证码登录"}
          </button>
        </form>

        {!isAdminPortal && panel === "login" && (
          <p className="auth-footer-tip">
            登录即代表同意
            <AgreementLinks />
          </p>
        )}

        {isAdminPortal && (
          <p className="auth-footer-tip">仅管理员可进入。普通用户请打开 /login</p>
        )}
      </div>

      <LegalModal kind={legal} onClose={() => setLegal(null)} />
    </div>
  );
}
