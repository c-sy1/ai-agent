import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, clearSession, getSession, setSession } from "../api";

const ORDER_PAGE_SIZE = 3;

const FAQ_ITEMS = [
  {
    q: "支付成功后多久开通 VIP？",
    a: "支付宝/微信到账后一般会自动开通；若页面未刷新，可稍等片刻或手动刷新本页查看状态。",
  },
  {
    q: "可以退款吗？",
    a: "虚拟会员服务开通后原则上不支持无理由退款。若重复扣款或支付异常，请保留订单号联系管理员核对。",
  },
  {
    q: "VIP 到期后会怎样？",
    a: "到期后恢复普通用户额度，视频与 PPT 专属能力将暂时不可用，续费后立即恢复。",
  },
];

function statusLabel(status) {
  if (status === "paid") return "已支付";
  if (status === "pending") return "待支付";
  if (status === "cancelled") return "已取消";
  if (status === "closed") return "已关闭";
  return status || "—";
}

function channelLabel(channel) {
  if (channel === "alipay") return "支付宝";
  if (channel === "wechat") return "微信";
  if (channel === "admin") return "管理员";
  return channel || "—";
}

function vipDaysLeft(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}

function maskPhone(p) {
  const s = (p || "").trim();
  if (!/^1\d{10}$/.test(s)) return s || "未绑定";
  return `${s.slice(0, 3)}****${s.slice(-4)}`;
}

const PHONE_RE = /^1\d{10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ProfileModal({ open, title, children, onClose, actions }) {
  if (!open) return null;
  return (
    <div className="profile-modal-mask" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
        <header className="profile-modal-head">
          <h3>{title}</h3>
          <button type="button" className="logout-btn" onClick={onClose}>
            关闭
          </button>
        </header>
        <div className="profile-modal-body">{children}</div>
        {actions ? <div className="profile-modal-actions">{actions}</div> : null}
      </div>
    </div>
  );
}

export default function Profile() {
  const navigate = useNavigate();
  const session = getSession();
  const [profile, setProfile] = useState(null);
  const [packages, setPackages] = useState([]);
  const [refundNote, setRefundNote] = useState("");
  const [payReady, setPayReady] = useState(false);
  const [alipayReady, setAlipayReady] = useState(false);
  const [wechatReady, setWechatReady] = useState(false);
  const [payChannel, setPayChannel] = useState("alipay");
  const [wechatQr, setWechatQr] = useState("");
  const [orders, setOrders] = useState([]);
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [oldSmsCode, setOldSmsCode] = useState("");
  const [sendingOldSms, setSendingOldSms] = useState(false);
  const [oldSmsCd, setOldSmsCd] = useState(0);
  const [phoneModal, setPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [newSmsCode, setNewSmsCode] = useState("");
  const [sendingNewSms, setSendingNewSms] = useState(false);
  const [newSmsCd, setNewSmsCd] = useState(0);
  const [changingPhone, setChangingPhone] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState("");
  const [phoneErr, setPhoneErr] = useState("");
  const [emailBound, setEmailBound] = useState(false);
  const [emailDisplay, setEmailDisplay] = useState("");
  const [emailModal, setEmailModal] = useState(null); // bind | change | unbind | null
  const [bindEmailInput, setBindEmailInput] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [sendingEmailCode, setSendingEmailCode] = useState(false);
  const [bindingEmail, setBindingEmail] = useState(false);
  const [emailCd, setEmailCd] = useState(0);
  const [securityMsg, setSecurityMsg] = useState("");
  const [securityErr, setSecurityErr] = useState("");
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState("");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [benefitDetail, setBenefitDetail] = useState(null);
  const [faqOpen, setFaqOpen] = useState(null);
  const [payToast, setPayToast] = useState(null);
  const [orderStatus, setOrderStatus] = useState("all");
  const [orderFrom, setOrderFrom] = useState("");
  const [orderTo, setOrderTo] = useState("");
  const [orderQ, setOrderQ] = useState("");
  const [orderPage, setOrderPage] = useState(1);
  const [orderDetail, setOrderDetail] = useState(null);
  const [selectedPkgId, setSelectedPkgId] = useState("");
  const [showOrders, setShowOrders] = useState(false);

  const refresh = async () => {
    const current = getSession();
    if (!current?.user_id) return;
    const [res, pkg, ord] = await Promise.all([
      api.profile(current.user_id),
      api.vipPackages(),
      api.vipOrders(current.user_id),
    ]);
    setProfile(res.data);
    setNickname(res.data.nickname || "");
    setPhone(res.data.phone || "");
    const bound = Boolean(res.data.email_bound ?? (res.data.email && !String(res.data.email).endsWith("@users.apex.local")));
    setEmailBound(bound);
    setEmailDisplay(res.data.email || "");
    if (!bound) {
      setBindEmailInput("");
      setEmailCode("");
    }
    setPackages(pkg.data?.packages || []);
    setRefundNote(pkg.data?.refund_note || "");
    const ali = Boolean(pkg.data?.channels?.alipay ?? pkg.data?.alipay_ready);
    const wx = Boolean(pkg.data?.channels?.wechat ?? pkg.data?.wechat_ready);
    setAlipayReady(ali);
    setWechatReady(wx);
    setPayReady(Boolean(pkg.data?.pay_ready) || ali || wx);
    setPayChannel(wx && !ali ? "wechat" : "alipay");
    setOrders(ord.data || []);
    setSession({
      ...current,
      user_id: res.data.user_id,
      username: res.data.username,
      nickname: res.data.nickname,
      email: res.data.email_bound ? res.data.email : "",
      phone: res.data.phone || "",
      is_vip: res.data.is_vip,
      is_admin: res.data.is_admin,
      vip_expire_at: res.data.vip_expire_at,
    });
  };

  useEffect(() => {
    if (!session?.user_id) {
      navigate("/login", { replace: true });
      return;
    }
    setLoading(true);
    refresh()
      .then(() => {
        const paid = new URLSearchParams(window.location.search).get("pay");
        if (paid) {
          setPayToast({
            type: "ok",
            title: "已返回支付结果",
            message: "若已成功付款，VIP 将自动开通。可刷新本页确认状态。",
          });
          window.history.replaceState({}, "", "/profile");
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh().catch(() => {});
      }
    };
    const onStorage = (e) => {
      if (e.key === "apex_user_session" || e.key === "apex_user") {
        const next = getSession();
        if (!next?.user_id) {
          navigate("/login", { replace: true });
          return;
        }
        refresh().catch((err) => setError(err.message));
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onStorage);
    };
  }, [session?.user_id, navigate]);

  useEffect(() => {
    if (emailCd <= 0) return undefined;
    const t = setTimeout(() => setEmailCd((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [emailCd]);

  useEffect(() => {
    if (oldSmsCd <= 0) return undefined;
    const t = setTimeout(() => setOldSmsCd((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [oldSmsCd]);

  useEffect(() => {
    if (newSmsCd <= 0) return undefined;
    const t = setTimeout(() => setNewSmsCd((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [newSmsCd]);

  const sendOldPhoneCode = async () => {
    setPhoneErr("");
    setPhoneMsg("");
    if (oldSmsCd > 0) return;
    const p = (phone || "").trim();
    if (!PHONE_RE.test(p)) {
      setPhoneErr("当前未绑定有效手机号");
      return;
    }
    setSendingOldSms(true);
    try {
      await api.sendSms({ phone: p, scene: "change_phone_old" });
      setOldSmsCd(60);
      setPhoneMsg("验证码已发送至当前手机号");
    } catch (err) {
      setPhoneErr(err.message);
    } finally {
      setSendingOldSms(false);
    }
  };

  const openChangePhoneModal = () => {
    setPhoneErr("");
    setPhoneMsg("");
    if (!PHONE_RE.test((phone || "").trim())) {
      setPhoneErr("当前未绑定手机号");
      return;
    }
    if (!/^\d{4,8}$/.test(oldSmsCode.trim())) {
      setPhoneErr("请先填写当前手机收到的验证码");
      return;
    }
    setNewPhone("");
    setNewSmsCode("");
    setPhoneModal(true);
  };

  const sendNewPhoneCode = async () => {
    setPhoneErr("");
    if (newSmsCd > 0) return;
    const p = newPhone.trim();
    if (!PHONE_RE.test(p)) {
      setPhoneErr("请填写 11 位新手机号");
      return;
    }
    if (p === (phone || "").trim()) {
      setPhoneErr("新手机号不能与当前号码相同");
      return;
    }
    setSendingNewSms(true);
    try {
      await api.sendSms({ phone: p, scene: "change_phone_new" });
      setNewSmsCd(60);
      setPhoneMsg("验证码已发送至新手机号");
    } catch (err) {
      setPhoneErr(err.message);
    } finally {
      setSendingNewSms(false);
    }
  };

  const submitChangePhone = async () => {
    setPhoneErr("");
    setPhoneMsg("");
    if (!/^\d{4,8}$/.test(oldSmsCode.trim())) {
      setPhoneErr("请填写原手机验证码");
      return;
    }
    if (!PHONE_RE.test(newPhone.trim())) {
      setPhoneErr("请填写 11 位新手机号");
      return;
    }
    if (!/^\d{4,8}$/.test(newSmsCode.trim())) {
      setPhoneErr("请填写新手机验证码");
      return;
    }
    setChangingPhone(true);
    try {
      const res = await api.changePhone({
        old_sms_code: oldSmsCode.trim(),
        new_phone: newPhone.trim(),
        new_sms_code: newSmsCode.trim(),
      });
      const next = res.data?.phone || newPhone.trim();
      setPhone(next);
      setProfile((p) => ({ ...p, phone: next }));
      const current = getSession();
      if (current) setSession({ ...current, phone: next });
      setOldSmsCode("");
      setNewPhone("");
      setNewSmsCode("");
      setPhoneModal(false);
      setPhoneMsg("手机号更换成功");
    } catch (err) {
      setPhoneErr(err.message);
    } finally {
      setChangingPhone(false);
    }
  };

  const openEmailModal = (mode) => {
    setSecurityErr("");
    setSecurityMsg("");
    setEmailCode("");
    setBindEmailInput(mode === "change" ? emailDisplay : "");
    setEmailModal(mode);
  };

  const sendBindEmailCode = async () => {
    setSecurityErr("");
    setSecurityMsg("");
    const mail = bindEmailInput.trim();
    if (!EMAIL_RE.test(mail)) {
      setSecurityErr("请填写正确邮箱");
      return;
    }
    setSendingEmailCode(true);
    try {
      await api.sendEmailCode({ email: mail, scene: "bind_email" });
      setEmailCd(60);
      setSecurityMsg("验证码已发送，请查收邮箱（含垃圾箱）");
    } catch (err) {
      setSecurityErr(err.message);
    } finally {
      setSendingEmailCode(false);
    }
  };

  const submitBindEmail = async () => {
    setSecurityErr("");
    setSecurityMsg("");
    const mail = bindEmailInput.trim();
    const code = emailCode.trim();
    if (!EMAIL_RE.test(mail)) {
      setSecurityErr("请填写正确邮箱");
      return;
    }
    if (!/^\d{4,8}$/.test(code)) {
      setSecurityErr("请填写邮箱验证码");
      return;
    }
    setBindingEmail(true);
    try {
      const res = await api.bindEmail({ email: mail, email_code: code });
      setEmailBound(true);
      setEmailDisplay(res.data?.email || mail);
      setEmailModal(null);
      setBindEmailInput("");
      setEmailCode("");
      const current = getSession();
      if (current) {
        setSession({
          ...current,
          email: res.data?.email || mail,
          email_bound: true,
        });
      }
      setSecurityMsg("邮箱操作成功");
      setProfile((p) => ({
        ...p,
        email: res.data?.email || mail,
        email_bound: true,
      }));
    } catch (err) {
      setSecurityErr(err.message);
    } finally {
      setBindingEmail(false);
    }
  };

  const doUnbindEmail = async () => {
    setSecurityErr("");
    setSecurityMsg("");
    try {
      await api.unbindEmail();
      setEmailBound(false);
      setEmailDisplay("");
      setEmailModal(null);
      setBindEmailInput("");
      setEmailCode("");
      const current = getSession();
      if (current) setSession({ ...current, email: "", email_bound: false });
      setProfile((p) => ({ ...p, email: "", email_bound: false }));
      setSecurityMsg("邮箱已解绑");
    } catch (err) {
      setSecurityErr(err.message);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    const current = getSession();
    if (!current?.user_id) return;
    setSaving(true);
    setError("");
    setOkMsg("");
    try {
      const res = await api.updateProfile({
        user_id: current.user_id,
        nickname,
      });
      setProfile((p) => ({ ...p, ...res.data }));
      setSession({
        ...current,
        username: res.data.username,
        nickname: res.data.nickname,
        email: res.data.email_bound ? res.data.email : current.email || "",
        phone: res.data.phone || current.phone || "",
      });
      setOkMsg("昵称已保存");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openPayResult = (data) => {
    const channel = data?.channel || payChannel;
    if (channel === "wechat") {
      const codeUrl = data?.code_url;
      if (!codeUrl) throw new Error("未返回微信收款码，请检查微信商户配置");
      setWechatQr(codeUrl);
      setPayToast({
        type: "ok",
        title: "请完成微信支付",
        message: "请使用微信扫码支付；付款成功后刷新本页查看 VIP 状态。",
      });
      return;
    }
    const payUrl = data?.pay_url;
    if (!payUrl) throw new Error("未返回支付链接，请检查支付宝商户配置");
    setPayToast({
      type: "ok",
      title: "正在跳转支付宝",
      message: "即将打开支付宝完成付款，支付成功后 VIP 会自动开通。",
    });
    setTimeout(() => {
      window.location.href = payUrl;
    }, 500);
  };

  const buy = async (packageId) => {
    const current = getSession();
    if (!current?.user_id) return;
    if (payChannel === "alipay" && !alipayReady) {
      setPayToast({ type: "err", title: "支付失败", message: "支付宝未配置，请改选微信或联系管理员" });
      return;
    }
    if (payChannel === "wechat" && !wechatReady) {
      setPayToast({ type: "err", title: "支付失败", message: "微信支付未配置，请改选支付宝或联系管理员" });
      return;
    }
    setPaying(packageId);
    setError("");
    setOkMsg("");
    setWechatQr("");
    try {
      const res = await api.vipRecharge({
        user_id: current.user_id,
        package_id: packageId,
        channel: payChannel,
      });
      openPayResult(res.data);
    } catch (err) {
      setPayToast({
        type: "err",
        title: "支付失败",
        message: err.message || "创建订单失败，请稍后重试",
      });
    } finally {
      setPaying("");
    }
  };

  const cancelOrder = async (orderId) => {
    const current = getSession();
    if (!current?.user_id) return;
    setError("");
    setOkMsg("");
    try {
      await api.vipCancelOrder(orderId, current.user_id);
      setOkMsg("待支付订单已取消");
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const continuePay = async (orderId) => {
    const current = getSession();
    if (!current?.user_id) return;
    setPaying(`order-${orderId}`);
    setError("");
    setOkMsg("");
    setWechatQr("");
    try {
      const res = await api.vipContinuePay(orderId, current.user_id);
      openPayResult(res.data);
    } catch (err) {
      setPayToast({
        type: "err",
        title: "继续支付失败",
        message: err.message || "请稍后重试",
      });
    } finally {
      setPaying("");
    }
  };

  const logout = () => {
    clearSession();
    setLogoutConfirm(false);
    navigate("/login", { replace: true });
  };

  const formalOrders = useMemo(() => {
    return (orders || []).filter((o) => {
      const pid = (o.package_id || "").toLowerCase();
      const name = o.package_name || "";
      if (pid === "vip_test") return false;
      if (name.includes("支付测试") || name.includes("1分钱")) return false;
      return true;
    });
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const kw = orderQ.trim().toLowerCase();
    return formalOrders.filter((o) => {
      if (orderStatus === "paid" && o.status !== "paid") return false;
      if (orderStatus === "cancelled" && o.status !== "cancelled") return false;
      if (orderStatus === "pending" && o.status !== "pending") return false;
      const day = (o.created_at || "").slice(0, 10);
      if (orderFrom && day && day < orderFrom) return false;
      if (orderTo && day && day > orderTo) return false;
      if (kw) {
        const hay = `${o.package_name || ""} ${o.out_trade_no || ""} ${o.id}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [formalOrders, orderStatus, orderFrom, orderTo, orderQ]);

  const orderPages = Math.max(1, Math.ceil(filteredOrders.length / ORDER_PAGE_SIZE));
  const pageOrders = filteredOrders.slice(
    (orderPage - 1) * ORDER_PAGE_SIZE,
    orderPage * ORDER_PAGE_SIZE
  );

  useEffect(() => {
    setOrderPage(1);
  }, [orderStatus, orderFrom, orderTo, orderQ]);

  const pricedPackages = useMemo(() => {
    return packages.map((p) => ({ ...p, payAmount: Number(p.price) }));
  }, [packages]);

  useEffect(() => {
    if (!pricedPackages.length) return;
    const reco = pricedPackages.find((p) => p.recommended) || pricedPackages[0];
    setSelectedPkgId((id) => (pricedPackages.some((p) => p.id === id) ? id : reco.id));
  }, [pricedPackages]);

  const selectedPkg = useMemo(
    () => pricedPackages.find((p) => p.id === selectedPkgId) || pricedPackages[0] || null,
    [pricedPackages, selectedPkgId]
  );

  if (loading) {
    return (
      <div className="page-scroll">
        <p style={{ color: "#636e72" }}>加载个人主页…</p>
      </div>
    );
  }

  const display = profile?.nickname || profile?.username || "用户";
  const usage = profile?.usage;
  const daysLeft = profile?.is_vip ? vipDaysLeft(profile?.vip_expire_at) : null;
  const showExpireBanner = profile?.is_vip && daysLeft != null && daysLeft <= 7;
  const benefitDetails = usage?.benefit_details || { free: [], vip: [] };
  const vipFeatureList = benefitDetails.vip?.length
    ? benefitDetails.vip
    : (usage?.benefits?.vip || []).map((t) => ({ title: t, detail: t })).length
      ? (usage?.benefits?.vip || []).map((t) => ({ title: t, detail: t }))
      : [
          { title: "对话额度不限", detail: "VIP 对话不限次" },
          { title: "更高生图额度", detail: "每日更多图片生成次数" },
          { title: "解锁 AI 视频", detail: "会员专属视频能力" },
          { title: "PPT 下载", detail: "导出演示文稿" },
        ];

  const chatU = usage?.chat;
  const imageU = usage?.image;

  return (
    <div className="page-scroll profile-page profile-clean">
      {showExpireBanner ? (
        <div className={`vip-expire-banner ${daysLeft < 0 ? "danger" : "warn"}`}>
          <strong>{daysLeft < 0 ? "VIP 已过期" : "VIP 即将到期"}</strong>
          <span>
            {daysLeft < 0
              ? `已过期 ${Math.abs(daysLeft)} 天`
              : daysLeft === 0
                ? "今天到期"
                : `还剩 ${daysLeft} 天`}
          </span>
          <a href="#vip-plans">去续费</a>
        </div>
      ) : null}

      <div className="profile-hero card profile-hero-clean">
        <div className="profile-avatar">{display.slice(0, 1)}</div>
        <div className="profile-hero-main">
          <h1>
            {display}
            {profile?.is_vip ? <span className="vip-badge">VIP</span> : null}
          </h1>
          <p className="profile-username">@{profile?.username}</p>
          <p className="profile-desc">
            {profile?.is_vip
              ? `VIP 至 ${profile.vip_expire_at ? profile.vip_expire_at.slice(0, 10) : "长期"}`
              : "普通用户"}
            {" · "}对话 {profile?.conversation_count ?? 0}
            {chatU
              ? ` · 今日对话 ${chatU.unlimited ? "不限" : `${chatU.used}/${chatU.limit}`}`
              : ""}
            {imageU
              ? ` · 生图 ${imageU.unlimited ? "不限" : `${imageU.used}/${imageU.limit}`}`
              : ""}
          </p>
        </div>
      </div>

      <div className="card sub-panel" id="vip-plans">
        <div className="sub-panel-head">
          <h2 className="panel-title">Apex 订阅</h2>
          <p className="profile-desc">选套餐开通 VIP，支付成功自动生效</p>
        </div>

        <div className="sub-plan-grid">
          {pricedPackages.map((p) => {
            const on = selectedPkg?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`sub-plan-card${on ? " on" : ""}${p.recommended ? " reco" : ""}`}
                onClick={() => setSelectedPkgId(p.id)}
              >
                <span className={`sub-radio${on ? " checked" : ""}`}>{on ? "✓" : ""}</span>
                {p.recommended ? <em className="sub-badge">推荐</em> : null}
                <strong className="sub-plan-price">¥{p.payAmount}</strong>
                <span className="sub-plan-name">{p.name}</span>
                <span className="sub-plan-desc">{p.desc || `${p.days || ""}天`}</span>
              </button>
            );
          })}
        </div>

        <ul className="sub-feature-list sub-feature-inline">
          {vipFeatureList.slice(0, 4).map((item) => (
            <li key={item.title}>
              <span className="tick">✓</span>
              <span>{item.title}</span>
            </li>
          ))}
        </ul>

        {payReady && wechatReady ? (
          <div className="pay-channel sub-pay-channel">
            <label>
              <input
                type="radio"
                name="payChannel"
                value="alipay"
                checked={payChannel === "alipay"}
                disabled={!alipayReady}
                onChange={() => setPayChannel("alipay")}
              />
              支付宝{!alipayReady ? "（未配置）" : ""}
            </label>
            <label>
              <input
                type="radio"
                name="payChannel"
                value="wechat"
                checked={payChannel === "wechat"}
                onChange={() => setPayChannel("wechat")}
              />
              微信
            </label>
          </div>
        ) : null}

        {wechatQr ? (
          <div className="wechat-qr" style={{ marginBottom: 12, textAlign: "center" }}>
            <p className="profile-desc">微信扫码支付</p>
            <img
              alt="微信支付二维码"
              width={180}
              height={180}
              src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(wechatQr)}`}
            />
            <div style={{ marginTop: 8 }}>
              <button type="button" className="btn-primary" onClick={() => refresh()}>
                已支付，刷新
              </button>
              <button type="button" className="logout-btn" style={{ marginLeft: 8 }} onClick={() => setWechatQr("")}>
                关闭
              </button>
            </div>
          </div>
        ) : null}

        {!payReady ? <p className="form-error soft">支付未就绪，可由管理端开通 VIP</p> : null}

        <button
          type="button"
          className="sub-cta"
          disabled={!!paying || !payReady || !selectedPkg}
          onClick={() => selectedPkg && buy(selectedPkg.id)}
        >
          <span className="sub-cta-main">
            {paying === selectedPkg?.id
              ? "创建订单中…"
              : !payReady
                ? "待配置支付"
                : selectedPkg
                  ? `¥${selectedPkg.payAmount} 立即开通`
                  : "请选择套餐"}
          </span>
          <span className="sub-cta-sub">支付成功自动开通</span>
        </button>

        <button type="button" className="orders-toggle" onClick={() => setShowOrders((v) => !v)}>
          {showOrders ? "收起订单" : `订单记录（${formalOrders.length}）`}
        </button>

        {showOrders ? (
          <div className="order-block order-block-lite">
            {pageOrders.length === 0 ? (
              <p className="profile-desc">暂无订单</p>
            ) : (
              <div className="order-list">
                {pageOrders.map((o) => (
                  <div
                    key={o.id}
                    className="order-row order-row-click"
                    onClick={(e) => {
                      if (e.target.closest("button")) return;
                      setOrderDetail(o);
                    }}
                  >
                    <div className="order-main">
                      <strong>{o.package_name}</strong>
                      <span className="order-date">
                        {o.created_at ? o.created_at.slice(0, 16).replace("T", " ") : "—"}
                      </span>
                    </div>
                    <div className="order-meta">
                      <span className="order-amount">¥{o.amount}</span>
                      <span className={`order-status status-${o.status}`}>{statusLabel(o.status)}</span>
                      {o.status === "pending" ? (
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={!!paying}
                          onClick={() => continuePay(o.id)}
                        >
                          继续支付
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="profile-account-stack">
        <form className="card profile-home-card" onSubmit={save}>
          <h2 className="panel-title">基础资料</h2>
          <div className="form-field">
            <label>用户名</label>
            <input value={profile?.username || ""} disabled readOnly />
          </div>
          <div className="form-field">
            <label>昵称</label>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="显示名称"
              required
            />
          </div>
          {error && <div className="form-error soft">{error}</div>}
          {okMsg && <div className="form-ok soft">{okMsg}</div>}
          <button type="submit" className="btn-soft" disabled={saving || !nickname.trim()}>
            {saving ? "保存中…" : "保存资料"}
          </button>
        </form>

        <section className="card profile-home-card">
          <h2 className="panel-title">手机号绑定</h2>
          <p className="card-hint">注册时已绑定手机号，可更换。</p>
          <div className="form-field">
            <label>当前手机号</label>
            <input value={maskPhone(phone)} disabled readOnly />
          </div>
          <div className="form-field">
            <label>短信验证码</label>
            <div className="sms-inline">
              <input
                inputMode="numeric"
                maxLength={8}
                value={oldSmsCode}
                onChange={(e) => setOldSmsCode(e.target.value)}
                placeholder="发送至当前手机号"
              />
              <button
                type="button"
                className="code-btn"
                onClick={sendOldPhoneCode}
                disabled={sendingOldSms || oldSmsCd > 0 || !PHONE_RE.test((phone || "").trim())}
              >
                {sendingOldSms ? "发送中…" : oldSmsCd > 0 ? `${oldSmsCd}s` : "获取验证码"}
              </button>
            </div>
          </div>
          {phoneErr && !phoneModal ? <div className="form-error soft">{phoneErr}</div> : null}
          {phoneMsg && !phoneModal ? <div className="form-ok soft">{phoneMsg}</div> : null}
          <button type="button" className="btn-soft" onClick={openChangePhoneModal}>
            更换手机号
          </button>
        </section>

        <section className="card profile-home-card">
          <h2 className="panel-title">账号安全</h2>
          <h3 className="security-sub">邮箱绑定</h3>
          <p className="card-hint">邮箱为选填，注册无需填写；绑定后可用邮箱验证码登录。</p>
          <div className="email-bound-box">
            <p className="email-bound-text">
              {emailBound ? (
                <>
                  已绑定邮箱：<strong>{emailDisplay}</strong>
                </>
              ) : (
                <>当前未绑定邮箱</>
              )}
            </p>
            <div className="security-actions">
              {emailBound ? (
                <>
                  <button type="button" className="btn-soft" onClick={() => openEmailModal("change")}>
                    更换邮箱
                  </button>
                  <button type="button" className="btn-danger-soft" onClick={() => openEmailModal("unbind")}>
                    解绑邮箱
                  </button>
                </>
              ) : (
                <button type="button" className="btn-soft" onClick={() => openEmailModal("bind")}>
                  绑定邮箱
                </button>
              )}
            </div>
          </div>
          {securityErr && !emailModal ? <div className="form-error soft">{securityErr}</div> : null}
          {securityMsg && !emailModal ? <div className="form-ok soft">{securityMsg}</div> : null}
        </section>

        <button type="button" className="profile-logout-bottom" onClick={() => setLogoutConfirm(true)}>
          退出登录
        </button>
      </div>

      <ProfileModal
        open={phoneModal}
        title="更换手机号"
        onClose={() => {
          setPhoneModal(false);
          setPhoneErr("");
        }}
        actions={
          <>
            <button type="button" className="btn-primary" disabled={changingPhone} onClick={submitChangePhone}>
              {changingPhone ? "提交中…" : "确认换绑"}
            </button>
            <button type="button" className="logout-btn" onClick={() => setPhoneModal(false)}>
              取消
            </button>
          </>
        }
      >
        <div className="form-field">
          <label>新手机号</label>
          <div className="sms-inline">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={11}
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="11 位新手机号"
            />
            <button
              type="button"
              className="code-btn"
              disabled={sendingNewSms || newSmsCd > 0 || !PHONE_RE.test(newPhone.trim())}
              onClick={sendNewPhoneCode}
            >
              {sendingNewSms ? "发送中…" : newSmsCd > 0 ? `${newSmsCd}s` : "获取验证码"}
            </button>
          </div>
        </div>
        <div className="form-field">
          <label>新手机验证码</label>
          <input
            inputMode="numeric"
            maxLength={8}
            value={newSmsCode}
            onChange={(e) => setNewSmsCode(e.target.value)}
            placeholder="新手机收到的验证码"
          />
        </div>
        <p className="card-hint" style={{ marginTop: 0 }}>
          需同时通过原手机验证码与新手机验证码校验。
        </p>
        {phoneErr ? <div className="form-error soft">{phoneErr}</div> : null}
        {phoneMsg ? <div className="form-ok soft">{phoneMsg}</div> : null}
      </ProfileModal>

      <ProfileModal
        open={emailModal === "bind" || emailModal === "change"}
        title={emailModal === "change" ? "更换邮箱" : "绑定邮箱"}
        onClose={() => setEmailModal(null)}
        actions={
          <>
            <button type="button" className="btn-primary" disabled={bindingEmail} onClick={submitBindEmail}>
              {bindingEmail ? "提交中…" : emailModal === "change" ? "确认更换" : "确认绑定"}
            </button>
            <button type="button" className="logout-btn" onClick={() => setEmailModal(null)}>
              取消
            </button>
          </>
        }
      >
        <div className="form-field">
          <label>邮箱</label>
          <div className="sms-inline">
            <input
              type="email"
              value={bindEmailInput}
              onChange={(e) => setBindEmailInput(e.target.value)}
              placeholder="name@example.com"
            />
            <button
              type="button"
              className="code-btn"
              disabled={sendingEmailCode || emailCd > 0 || !EMAIL_RE.test(bindEmailInput.trim())}
              onClick={sendBindEmailCode}
            >
              {sendingEmailCode ? "发送中…" : emailCd > 0 ? `${emailCd}s` : "获取验证码"}
            </button>
          </div>
        </div>
        <div className="form-field">
          <label>邮箱验证码</label>
          <input
            inputMode="numeric"
            maxLength={8}
            value={emailCode}
            onChange={(e) => setEmailCode(e.target.value)}
            placeholder="请输入邮箱验证码"
          />
        </div>
        {securityErr ? <div className="form-error soft">{securityErr}</div> : null}
        {securityMsg ? <div className="form-ok soft">{securityMsg}</div> : null}
      </ProfileModal>

      <ProfileModal
        open={emailModal === "unbind"}
        title="解绑邮箱"
        onClose={() => setEmailModal(null)}
        actions={
          <>
            <button type="button" className="btn-danger-soft" onClick={doUnbindEmail}>
              确认解绑
            </button>
            <button type="button" className="logout-btn" onClick={() => setEmailModal(null)}>
              取消
            </button>
          </>
        }
      >
        <p style={{ margin: 0, color: "#636e72", fontSize: 14, lineHeight: 1.6 }}>
          确定解绑邮箱 <strong>{emailDisplay}</strong>？解绑后将无法使用邮箱验证码登录。
        </p>
        {securityErr ? <div className="form-error soft">{securityErr}</div> : null}
      </ProfileModal>

      <ProfileModal
        open={logoutConfirm}
        title="退出登录"
        onClose={() => setLogoutConfirm(false)}
        actions={
          <>
            <button type="button" className="btn-danger-soft" onClick={logout}>
              确认退出
            </button>
            <button type="button" className="logout-btn" onClick={() => setLogoutConfirm(false)}>
              取消
            </button>
          </>
        }
      >
        <p style={{ margin: 0, color: "#636e72", fontSize: 14 }}>确定退出当前账号吗？</p>
      </ProfileModal>

      <ProfileModal
        open={Boolean(benefitDetail)}
        title={benefitDetail?.title || "权益说明"}
        onClose={() => setBenefitDetail(null)}
      >
        <p>{benefitDetail?.detail}</p>
      </ProfileModal>

      <ProfileModal
        open={Boolean(payToast)}
        title={payToast?.title || "提示"}
        onClose={() => setPayToast(null)}
        actions={
          <button type="button" className="btn-primary" onClick={() => setPayToast(null)}>
            知道了
          </button>
        }
      >
        <p className={payToast?.type === "err" ? "form-error" : "form-ok"} style={{ margin: 0 }}>
          {payToast?.message}
        </p>
      </ProfileModal>

      <ProfileModal
        open={Boolean(orderDetail)}
        title="订单详情"
        onClose={() => setOrderDetail(null)}
        actions={
          <>
            {orderDetail?.status === "pending" ? (
              <button
                type="button"
                className="btn-primary"
                disabled={!!paying}
                onClick={() => {
                  const id = orderDetail.id;
                  setOrderDetail(null);
                  continuePay(id);
                }}
              >
                继续支付
              </button>
            ) : null}
            <button type="button" className="logout-btn" onClick={() => setOrderDetail(null)}>
              关闭
            </button>
          </>
        }
      >
        {orderDetail ? (
          <dl className="order-detail-dl">
            <div>
              <dt>套餐</dt>
              <dd>{orderDetail.package_name}</dd>
            </div>
            <div>
              <dt>金额</dt>
              <dd>¥{orderDetail.amount}</dd>
            </div>
            <div>
              <dt>状态</dt>
              <dd>
                <span className={`order-status status-${orderDetail.status}`}>
                  {statusLabel(orderDetail.status)}
                </span>
              </dd>
            </div>
            <div>
              <dt>支付渠道</dt>
              <dd>{channelLabel(orderDetail.channel)}</dd>
            </div>
            <div>
              <dt>开通天数</dt>
              <dd>{orderDetail.days || "—"} 天</dd>
            </div>
            <div>
              <dt>下单时间</dt>
              <dd>
                {orderDetail.created_at
                  ? orderDetail.created_at.slice(0, 19).replace("T", " ")
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>订单号</dt>
              <dd className="mono">{orderDetail.id}</dd>
            </div>
            <div>
              <dt>商户单号 / 交易流水</dt>
              <dd className="mono">{orderDetail.out_trade_no || "—"}</dd>
            </div>
            {orderDetail.remark ? (
              <div>
                <dt>备注</dt>
                <dd>{orderDetail.remark}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </ProfileModal>
    </div>
  );
}
