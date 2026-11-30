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
            "在地图里查询地点坐标并打点；用行程规划生成一日游建议；在「我的知识库」浏览资料。"
            "左侧可新建对话，个人中心可查看额度与开通 VIP。"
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
        "title": "新用户免费试用规则",
        "content": (
            "新注册用户默认享有每日免费对话与生图额度（以个人中心展示为准）。"
            "额度用尽后可次日恢复，或开通 VIP 提升上限并解锁视频、PPT 等能力。"
            "试用仅限本人账号合规使用，请勿批量注册或滥用接口。"
        ),
    },
    {
        "category": "常见问题",
        "title": "知识库文档上传",
        "content": (
            "公共知识库由管理员在后台维护，用户端可在「我的知识库」浏览、在「帮助与知识库」查看 FAQ。"
            "对话中上传图片用于识别/修图时，建议 JPG / PNG / WebP，单张不超过 10MB。"
            "上传失败可检查网络后重试，或提交反馈并附上截图。"
        ),
    },
    {
        "category": "常见问题",
        "title": "优惠券问题",
        "content": (
            "若账户中有可用优惠券，开通 VIP 下单时会自动展示并选择抵扣。"
            "每笔订单通常仅可使用一张券；过期、已核销或未满足门槛的券不可用。"
            "券码异常或抵扣未生效时，请携带订单编号在「我的反馈工单」提交反馈。"
        ),
    },
    {
        "category": "常见问题",
        "title": "VIP 到期说明",
        "content": (
            "VIP 到期后自动恢复普通用户额度，视频与 PPT 等专属能力将暂时不可用。"
            "可在个人中心续费；续费成功后权益立即恢复，剩余天数按规则累加或覆盖（以订单说明为准）。"
            "支付异常请保留订单号提交反馈，管理员将尽快核查。"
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

_FAQ_ENSURE_TITLES = {
    "新用户免费试用规则",
    "知识库文档上传",
    "优惠券问题",
    "VIP 到期说明",
}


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

    by_title = {d["title"]: d for d in _SEED_DOCS if d["title"] in _FAQ_ENSURE_TITLES}
    for title, item in by_title.items():
        exists = (
            db.query(KnowledgeDoc)
            .filter(KnowledgeDoc.category == "常见问题", KnowledgeDoc.title == title)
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
