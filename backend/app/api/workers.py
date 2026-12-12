from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_active_worker
from app.core.database import get_db
from app.models.models import SalarySetting, WorkMode, Worker
from app.schemas.schemas import (
    OnboardingCompleteRequest,
    WorkModeOut,
    WorkerCreate,
    WorkerOut,
    WorkerUpdate,
)
from app.services.calculation import recalculate_month_summary
from app.services.calendar_vn import get_month_calendar_info
from app.services.seed import ensure_default_leave_policies, ensure_default_worker, ensure_work_modes

router = APIRouter(prefix="/api", tags=["Hồ sơ & Phương thức công"])


@router.get("/work-modes", response_model=list[WorkModeOut])
def list_work_modes(db: Session = Depends(get_db)):
    ensure_work_modes(db)
    return db.scalars(select(WorkMode).order_by(WorkMode.code)).all()


@router.get("/workers", response_model=list[WorkerOut])
def list_workers(db: Session = Depends(get_db)):
    ensure_default_worker(db)
    return db.scalars(select(Worker).order_by(Worker.id.asc())).all()


@router.get("/workers/current", response_model=WorkerOut)
def get_current_worker(worker_id: int | None = None, db: Session = Depends(get_db)):
    return get_active_worker(db, worker_id)


@router.post("/workers", response_model=WorkerOut, status_code=201)
def create_worker(payload: WorkerCreate, db: Session = Depends(get_db)):
    worker = Worker(
        name=payload.name.strip(),
        worker_type=payload.worker_type,
        active_work_mode=payload.active_work_mode,
        onboarding_completed=True,
    )
    db.add(worker)
    db.commit()
    db.refresh(worker)
    ensure_default_leave_policies(db, worker.id)
    return worker


@router.patch("/workers/current", response_model=WorkerOut)
def update_current_worker(
    payload: WorkerUpdate,
    worker_id: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    if payload.name is not None:
        worker.name = payload.name.strip()
    if payload.worker_type is not None:
        # Chỉ đổi loại hình lao động cho các ghi nhận mới, tuyệt đối không xóa/đổi dữ liệu lịch sử
        worker.worker_type = payload.worker_type
    if payload.active_work_mode is not None:
        worker.active_work_mode = payload.active_work_mode
    if payload.onboarding_completed is not None:
        worker.onboarding_completed = payload.onboarding_completed
    db.commit()
    db.refresh(worker)
    return worker


@router.post("/workers/onboarding", response_model=WorkerOut)
def complete_onboarding(
    payload: OnboardingCompleteRequest,
    worker_id: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)

    use_auto = (
        payload.auto_standard_days
        if payload.auto_standard_days is not None
        else (payload.standard_work_days is None)
    )
    resolved_std_days = payload.standard_work_days
    if payload.worker_type == "cong_nhan" and payload.active_work_mode in ("daily", "combined"):
        if use_auto or resolved_std_days is None:
            cal = get_month_calendar_info(payload.year, payload.month, payload.holiday_dates_json)
            resolved_std_days = Decimal(str(cal["recommended_standard_work_days"]))

    worker.name = payload.name.strip()
    worker.worker_type = payload.worker_type
    worker.active_work_mode = payload.active_work_mode
    worker.onboarding_completed = True
    db.flush()

    setting = db.scalars(
        select(SalarySetting).where(
            SalarySetting.worker_id == worker.id,
            SalarySetting.year == payload.year,
            SalarySetting.month == payload.month,
        )
    ).first()
    if setting is None:
        setting = SalarySetting(
            worker_id=worker.id,
            year=payload.year,
            month=payload.month,
        )
        db.add(setting)

    setting.worker_type_snapshot = payload.worker_type
    setting.monthly_base_salary = payload.monthly_base_salary
    setting.standard_work_days = resolved_std_days
    setting.auto_standard_days = use_auto
    setting.sunday_multiplier = payload.sunday_multiplier
    setting.holiday_dates_json = payload.holiday_dates_json
    setting.daily_wage = payload.daily_wage
    setting.seniority_fixed_allowance = payload.seniority_fixed_allowance
    setting.seniority_years = payload.seniority_years
    setting.seniority_per_year_amount = payload.seniority_per_year_amount
    setting.attendance_bonus_amount = payload.attendance_bonus_amount
    setting.attendance_rule_type = payload.attendance_rule_type

    db.commit()
    db.refresh(worker)
    recalculate_month_summary(db, worker.id, payload.year, payload.month)
    return worker
