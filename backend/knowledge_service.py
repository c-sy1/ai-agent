"""通用知识库：分类文档 + 简易关键词检索（供对话引用）。"""
from __future__ import annotations

from sqlalchemy.orm import Session

from database import KnowledgeDoc

KB_CATEGORIES = ["使用说明", "业务资料", "常见问题"]

_LEGACY_CAT = {
    "红色文化": "业务资料",
    "景点介绍": "业务资料",
    "历史人文": "业务资料",
    "文旅": "业务资料",
}

_SEED_DOCS = [
    {
        "category": "使用说明",
        "title": "Apex AI 能做什么",
        "content": (
            "Apex AI 是通用智能助手。你可以：在工具箱使用写作、翻译、画图、修图、PPT 等能力；"
            "在地图里查询地点坐标并打点；用行程规划生成一日游建议；在知识库上传资料供对话引用。"
            "左侧可新建对话，个人主页可查看额度与开通 VIP。"
        ),
    },
    {
        "category": "使用说明",
        "title": "地图与定位怎么用",
        "content": (
            "打开「地图」页，登录后提问具体地点（建议带城市），例如「保定西大街在哪」。"
            "系统会检索坐标并在右侧地图标记。也支持问「帮我规划保定一日游」生成分站路线并按序打点。"
        ),
    },
    {
        "category": "常见问题",
        "title": "VIP 充值怎么开通？",
        "content": (
            "进入「个人中心」选择月卡 / 季卡 / 年卡套餐，确认订单后通过支付宝完成支付。"
            "到账后一般会自动开通 VIP；若页面未刷新，可稍等片刻或手动刷新查看状态。"
            "支付异常时请保留订单号，在「帮助与知识库 → 我的反馈工单」提交反馈。"
        ),
    },
    {
        "category": "常见问题",
        "title": "文档上传有什么要求？",
        "content": (
            "知识库资料由管理员在管理端维护；用户端可在「帮助与知识库」浏览公共 FAQ。"
            "对话中上传图片用于修图/识别时，建议使用常见格式（JPG / PNG / WebP），单张不超过 10MB。"
            "上传失败可检查网络后重试，或提交反馈并附上截图。"
        ),
    },
    {
        "category": "常见问题",
        "title": "优惠券怎么使用？",
        "content": (
            "若账户中有可用优惠券，开通 VIP 下单时会自动展示可用券并选择抵扣。"
            "每笔订单通常仅可使用一张券；过期、已核销或未满足门槛的券不可用。"
            "券码异常或抵扣未生效时，请携带订单编号提交反馈，管理员将尽快核查。"
        ),
    },
    {
        "category": "常见问题",
        "title": "验证码收不到怎么办",
        "content": (
            "登录 / 找回密码优先使用手机号或邮箱验证码。请确认号码或邮箱填写正确，并检查垃圾箱。"
            "若仍收不到，可稍后再试或联系管理员排查通道配置。"
        ),
    },
    {
        "category": "业务资料",
        "title": "知识库如何被对话使用",
        "content": (
            "管理端维护的公共知识库文档，会在用户提问时按关键词自动检索。"
            "命中后内容会注入回答上下文，并在回复末尾标注「已参考知识库」。"
            "适合放产品说明、业务口径、FAQ 等，避免模型凭空编造。"
        ),
    },
]

# 即使库里已有旧文档，也补齐帮助页需要的 FAQ 标题
_FAQ_ENSURE = [
    d for d in _SEED_DOCS if d["category"] == "常见问题" and "VIP 充值" in d["title"]
] + [
    d for d in _SEED_DOCS if d["category"] == "常见问题" and "文档上传" in d["title"]
] + [
    d for d in _SEED_DOCS if d["category"] == "常见问题" and "优惠券" in d["title"]
]


def migrate_legacy_categories(db: Session) -> None:
    for old, new in _LEGACY_CAT.items():
        db.query(KnowledgeDoc).filter(KnowledgeDoc.category == old).update(
            {KnowledgeDoc.category: new},
            synchronize_session=False,
        )
    db.commit()


def ensure_seed_docs(db: Session) -> None:
    migrate_legacy_categories(db)
    if db.query(KnowledgeDoc).count() == 0:
        for item in _SEED_DOCS:
            db.add(
                KnowledgeDoc(
                    category=item["category"],
                    title=item["title"],
                    content=item["content"],
                    user_id=0,
                )
            )
        db.commit()
        return

    for item in _FAQ_ENSURE:
        exists = (
            db.query(KnowledgeDoc)
            .filter(
                KnowledgeDoc.category == "常见问题",
                KnowledgeDoc.title == item["title"],
            )
            .first()
        )
        if exists is None:
            db.add(
                KnowledgeDoc(
                    category=item["category"],
                    title=item["title"],
                    content=item["content"],
                    user_id=0,
                )
            )
    db.commit()


def list_docs(db: Session, category: str | None = None) -> list[KnowledgeDoc]:
    q = db.query(KnowledgeDoc)
    if category and category != "all":
        q = q.filter(KnowledgeDoc.category == category)
    return q.order_by(KnowledgeDoc.id.desc()).all()
