import re
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_active_worker
from app.core.database import get_db
from app.models.models import LeavePolicy, SalarySetting
from app.schemas.schemas import (
    LeavePolicyCreate,
    LeavePolicyOut,
    LeavePolicyUpdate,
    MonthCalendarInfoOut,
    SalarySettingOut,
    SalarySettingUpsert,
)
from app.services.calculation import compute_setting_daily_rate, recalculate_month_summary
from app.services.calendar_vn import get_month_calendar_info
from app.services.seed import ensure_default_leave_policies

router = APIRouter(prefix="/api", tags=["Cài đặt lương & Nghỉ phép"])


def _to_salary_setting_out(setting: SalarySetting) -> SalarySettingOut:
    out = SalarySettingOut.model_validate(setting)
    out.computed_daily_rate = compute_setting_daily_rate(setting, setting.worker_type_snapshot)
    return out


@router.get("/calendar-info/{year}/{month}", response_model=MonthCalendarInfoOut)
def get_calendar_info(
    year: int,
    month: int,
    worker_id: int | None = None,
    holiday_dates_json: str | None = None,
    db: Session = Depends(get_db),
):
    if month < 1 or month > 12 or year < 2000 or year > 2100:
        raise HTTPException(status_code=400, detail="Tháng hoặc năm không hợp lệ.")
    effective_holidays_json = holiday_dates_json
    if effective_holidays_json is None:
        worker = get_active_worker(db, worker_id)
        setting = db.scalars(
            select(SalarySetting).where(
                SalarySetting.worker_id == worker.id,
                SalarySetting.year == year,
                SalarySetting.month == month,
            )
        ).first()
        if setting is not None and setting.holiday_dates_json:
            effective_holidays_json = setting.holiday_dates_json
    return get_month_calendar_info(year, month, effective_holidays_json)


@router.get("/salary-settings", response_model=list[SalarySettingOut])
def list_salary_settings(
    worker_id: int | None = None,
    year: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(SalarySetting).where(SalarySetting.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(SalarySetting.year == year)
    stmt = stmt.order_by(SalarySetting.year.desc(), SalarySetting.month.desc())
    rows = db.scalars(stmt).all()
    return [_to_salary_setting_out(row) for row in rows]


@router.get("/salary-settings/{year}/{month}", response_model=SalarySettingOut | None)
def get_salary_setting(
    year: int,
    month: int,
    worker_id: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    row = db.scalars(
        select(SalarySetting).where(
            SalarySetting.worker_id == worker.id,
            SalarySetting.year == year,
            SalarySetting.month == month,
        )
    ).first()
    if row is None:
        return None
    return _to_salary_setting_out(row)


@router.put("/salary-settings", response_model=SalarySettingOut)
def upsert_salary_setting(
    payload: SalarySettingUpsert,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, payload.worker_id)
    effective_type = payload.worker_type_snapshot or worker.worker_type

    use_auto = (
        payload.auto_standard_days
        if payload.auto_standard_days is not None
        else (payload.standard_work_days is None)
    )
    resolved_std_days = payload.standard_work_days
    if effective_type == "cong_nhan" and (use_auto or resolved_std_days is None):
        cal = get_month_calendar_info(payload.year, payload.month, payload.holiday_dates_json)
        resolved_std_days = Decimal(str(cal["recommended_standard_work_days"]))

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

    setting.worker_type_snapshot = effective_type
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
    setting.attendance_max_leave_days = payload.attendance_max_leave_days
    setting.attendance_min_work_days = payload.attendance_min_work_days
    setting.attendance_custom_note = payload.attendance_custom_note
    setting.effective_date = payload.effective_date
    setting.note = payload.note

    db.commit()
    db.refresh(setting)
    # Cập nhật tổng hợp tháng cho tháng được cấu hình (không làm thay đổi các bản ghi ngày công đã lưu trước đó)
    recalculate_month_summary(db, worker.id, payload.year, payload.month)
    return _to_salary_setting_out(setting)


# --- Leave Policies ---
@router.get("/leave-policies", response_model=list[LeavePolicyOut])
def list_leave_policies(worker_id: int | None = None, db: Session = Depends(get_db)):
    worker = get_active_worker(db, worker_id)
    ensure_default_leave_policies(db, worker.id)
    return db.scalars(
        select(LeavePolicy).where(LeavePolicy.worker_id == worker.id).order_by(LeavePolicy.id.asc())
    ).all()


@router.post("/leave-policies", response_model=LeavePolicyOut, status_code=201)
def create_leave_policy(payload: LeavePolicyCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    slug = re.sub(r"[^a-z0-9_]+", "_", payload.leave_type.strip().lower()).strip("_")
    if not slug:
        raise HTTPException(status_code=400, detail="Mã loại nghỉ không hợp lệ.")
    existing = db.scalars(
        select(LeavePolicy).where(
            LeavePolicy.worker_id == worker.id,
            LeavePolicy.leave_type == slug,
        )
    ).first()
    if existing is not None:
        raise HTTPException(status_code=400, detail="Loại nghỉ này đã tồn tại.")

    policy = LeavePolicy(
        worker_id=worker.id,
        leave_type=slug,
        label=payload.label.strip(),
        salary_impact=payload.salary_impact,
        allowance_impact=payload.allowance_impact,
        bonus_impact=payload.bonus_impact,
        counts_as_absence_for_attendance=payload.counts_as_absence_for_attendance,
        is_custom=True,
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return policy


@router.patch("/leave-policies/{policy_id}", response_model=LeavePolicyOut)
def update_leave_policy(policy_id: int, payload: LeavePolicyUpdate, db: Session = Depends(get_db)):
    policy = db.get(LeavePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cấu hình loại nghỉ.")

    if payload.label is not None:
        policy.label = payload.label.strip()
    if payload.salary_impact is not None:
        policy.salary_impact = payload.salary_impact
    if payload.allowance_impact is not None:
        policy.allowance_impact = payload.allowance_impact
    if payload.bonus_impact is not None:
        policy.bonus_impact = payload.bonus_impact
    if payload.counts_as_absence_for_attendance is not None:
        policy.counts_as_absence_for_attendance = payload.counts_as_absence_for_attendance

    db.commit()
    db.refresh(policy)
    return policy


@router.delete("/leave-policies/{policy_id}")
def delete_leave_policy(policy_id: int, db: Session = Depends(get_db)):
    policy = db.get(LeavePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy cấu hình loại nghỉ.")
    if not policy.is_custom:
        raise HTTPException(status_code=400, detail="Không thể xóa loại nghỉ mặc định của hệ thống.")
    db.delete(policy)
    db.commit()
    return {"message": "Đã xóa loại nghỉ tùy chỉnh."}
