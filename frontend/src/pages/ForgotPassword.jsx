import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";

const PHONE_RE = /^1\d{10}$/;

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

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    phone: "",
    sms_code: "",
    password: "",
    password2: "",
  });
  const [fieldErr, setFieldErr] = useState({});
  const [formError, setFormError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [left, setLeft] = useState(0);
  const [demoCode, setDemoCode] = useState("");

  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setFormError("");
    setOkMsg("");
    setFieldErr((fe) => ({ ...fe, [name]: "" }));
  };

  const validateLive = useMemo(() => {
    const errs = {};
    if (!PHONE_RE.test(form.phone.trim())) errs.phone = "请输入 11 位手机号";
    if (!/^\d{4,8}$/.test(form.sms_code.trim())) errs.sms_code = "请输入短信验证码";
    if (form.password.length < 6) errs.password = "新密码至少 6 位";
    if (form.password2 !== form.password) errs.password2 = "两次密码不一致";
    return errs;
  }, [form]);

  const canSubmit = Object.keys(validateLive).length === 0 && !loading;

  const sendSms = async () => {
    setFormError("");
    setDemoCode("");
    const phone = form.phone.trim();
    if (!PHONE_RE.test(phone)) {
      setFieldErr((fe) => ({ ...fe, phone: "请输入 11 位手机号" }));
      return;
    }
    setSending(true);
    try {
      const res = await api.sendSms({ phone, scene: "reset_password" });
      setLeft(60);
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
    setOkMsg("");
    try {
      await api.resetPassword({
        phone: form.phone.trim(),
        sms_code: form.sms_code.trim(),
        new_password: form.password,
      });
      setOkMsg("密码已重置，请使用新密码登录");
      setTimeout(() => navigate("/login", { replace: true }), 1200);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">🤖</div>
          <h1>Apex AI</h1>
          <p>找回密码</p>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate>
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
                placeholder="已绑定账号的手机号"
                autoComplete="tel"
              />
              <button
                type="button"
                className="code-btn"
                disabled={sending || left > 0 || !PHONE_RE.test(form.phone.trim())}
                onClick={sendSms}
              >
                {left > 0 ? `${left}s` : "获取验证码"}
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
              placeholder="请输入短信验证码"
            />
            <FieldError msg={fieldErr.sms_code} />
          </div>

          <div className="form-field">
            <label>设置新密码</label>
            <PasswordInput
              name="password"
              value={form.password}
              onChange={onChange}
              placeholder="至少 6 位"
              autoComplete="new-password"
            />
            <FieldError msg={fieldErr.password} />
          </div>

          <div className="form-field">
            <label>确认新密码</label>
            <PasswordInput
              name="password2"
              value={form.password2}
              onChange={onChange}
              placeholder="再次输入新密码"
              autoComplete="new-password"
            />
            <FieldError msg={fieldErr.password2} />
          </div>

          {demoCode && <div className="demo-code">演示通道验证码：{demoCode}</div>}
          {formError && <p className="form-error soft">{formError}</p>}
          {okMsg && <p className="form-ok soft">{okMsg}</p>}

          <button type="submit" className="btn-primary auth-submit" disabled={!canSubmit}>
            {loading ? "请稍候…" : "重置密码"}
          </button>
        </form>

        <p className="auth-footer-tip">
          <Link to="/login" className="linkish">
            返回登录
          </Link>
        </p>
      </div>
    </div>
  );
}
