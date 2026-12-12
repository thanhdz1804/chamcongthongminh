from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import LeavePolicy, WorkMode, Worker

DEFAULT_WORK_MODES = [
    {
        "code": "daily",
        "name": "Tính theo ngày",
        "description": "Tính tiền công dựa trên số ngày công thực tế (1 công, 0,5 công, nghỉ hoặc tùy chỉnh).",
    },
    {
        "code": "product",
        "name": "Tính theo sản phẩm",
        "description": "Tính tiền công dựa trên số lượng sản phẩm hoàn thành nhân với đơn giá tại thời điểm ghi nhận.",
    },
    {
        "code": "combined",
        "name": "Tính kết hợp",
        "description": "Ghi đồng thời cả ngày công và sản phẩm trong cùng một tháng.",
    },
]

DEFAULT_LEAVE_POLICIES = [
    {
        "leave_type": "nghi_phep",
        "label": "Nghỉ phép",
        "salary_impact": "keep",
        "allowance_impact": "keep",
        "bonus_impact": "keep",
        "counts_as_absence_for_attendance": False,
        "is_custom": False,
    },
    {
        "leave_type": "nghi_khong_phep",
        "label": "Nghỉ không phép",
        "salary_impact": "deduct",
        "allowance_impact": "deduct",
        "bonus_impact": "deduct",
        "counts_as_absence_for_attendance": True,
        "is_custom": False,
    },
    {
        "leave_type": "nghi_om",
        "label": "Nghỉ ốm",
        "salary_impact": "deduct",
        "allowance_impact": "keep",
        "bonus_impact": "deduct",
        "counts_as_absence_for_attendance": True,
        "is_custom": False,
    },
    {
        "leave_type": "nghi_viec_rieng",
        "label": "Nghỉ việc riêng",
        "salary_impact": "deduct",
        "allowance_impact": "keep",
        "bonus_impact": "deduct",
        "counts_as_absence_for_attendance": True,
        "is_custom": False,
    },
    {
        "leave_type": "nghi_nua_ngay",
        "label": "Nghỉ nửa ngày",
        "salary_impact": "deduct",
        "allowance_impact": "keep",
        "bonus_impact": "keep",
        "counts_as_absence_for_attendance": True,
        "is_custom": False,
    },
]


def ensure_work_modes(db: Session) -> None:
    existing = {m.code for m in db.scalars(select(WorkMode)).all()}
    created = False
    for mode in DEFAULT_WORK_MODES:
        if mode["code"] not in existing:
            db.add(WorkMode(**mode, is_active=True))
            created = True
    if created:
        db.commit()


def ensure_default_leave_policies(db: Session, worker_id: int) -> None:
    existing = {
        lp.leave_type
        for lp in db.scalars(select(LeavePolicy).where(LeavePolicy.worker_id == worker_id)).all()
    }
    created = False
    for policy in DEFAULT_LEAVE_POLICIES:
        if policy["leave_type"] not in existing:
            db.add(LeavePolicy(worker_id=worker_id, **policy))
            created = True
    if created:
        db.commit()


def ensure_default_worker(db: Session) -> Worker:
    ensure_work_modes(db)
    worker = db.scalars(select(Worker).order_by(Worker.id.asc())).first()
    if worker is None:
        worker = Worker(
            name="Sổ của tôi",
            worker_type="cong_nhan",
            active_work_mode="daily",
            onboarding_completed=False,
        )
        db.add(worker)
        db.commit()
        db.refresh(worker)
    ensure_default_leave_policies(db, worker.id)
    return worker
