from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import (
    Advance,
    Allowance,
    AttendanceRecord,
    Bonus,
    Deduction,
    LeaveRecord,
    MonthlySummary,
    ProductWorkRecord,
    SalarySetting,
    Worker,
    YearlySummary,
)


def q2(value: Decimal | int | float | None) -> Decimal:
    if value is None:
        return Decimal("0.00")
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_setting_daily_rate(setting: SalarySetting | None, worker_type: str) -> Decimal:
    if setting is None:
        return Decimal("0.00")
    effective_type = setting.worker_type_snapshot or worker_type
    if effective_type == "cong_nhan":
        if setting.standard_work_days and Decimal(setting.standard_work_days) > 0:
            return q2(Decimal(setting.monthly_base_salary) / Decimal(setting.standard_work_days))
        return Decimal("0.00")
    return q2(setting.daily_wage)


def get_salary_setting_for_month(db: Session, worker_id: int, year: int, month: int) -> SalarySetting | None:
    return db.scalars(
        select(SalarySetting).where(
            SalarySetting.worker_id == worker_id,
            SalarySetting.year == year,
            SalarySetting.month == month,
        )
    ).first()


def resolve_daily_rate_for_entry(
    db: Session,
    worker: Worker,
    year: int,
    month: int,
    override: Decimal | None = None,
) -> tuple[Decimal, str]:
    if override is not None:
        return q2(override), worker.worker_type

    setting = get_salary_setting_for_month(db, worker.id, year, month)
    if worker.worker_type == "cong_nhan":
        if setting is None or setting.standard_work_days is None or Decimal(setting.standard_work_days) <= 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Tháng {month:02d}/{year} chưa thiết lập lương cơ bản và số ngày công tiêu chuẩn. "
                    "Vui lòng thiết lập riêng cho tháng này trước khi ghi ngày công."
                ),
            )
        rate = q2(Decimal(setting.monthly_base_salary) / Decimal(setting.standard_work_days))
        return rate, "cong_nhan"

    # Thợ xây: ưu tiên đơn giá tháng hiện tại, nếu chưa có thì lấy đơn giá gần nhất trước đó
    if setting is not None and Decimal(setting.daily_wage) > 0:
        return q2(setting.daily_wage), "tho_xay"

    recent_settings = db.scalars(
        select(SalarySetting)
        .where(
            SalarySetting.worker_id == worker.id,
            SalarySetting.daily_wage > 0,
        )
        .order_by(SalarySetting.year.desc(), SalarySetting.month.desc())
    ).all()
    for candidate in recent_settings:
        if (candidate.year, candidate.month) <= (year, month):
            return q2(candidate.daily_wage), "tho_xay"

    raise HTTPException(
        status_code=400,
        detail="Chưa thiết lập tiền công một ngày cho Thợ xây. Vui lòng nhập tiền công ngày trong Cài đặt lương hoặc nhập trực tiếp.",
    )


def resolve_attendance_multiplier(
    db: Session,
    worker_id: int,
    work_date: date,
    explicit_multiplier: Decimal | None = None,
) -> tuple[bool, Decimal]:
    is_sunday = work_date.weekday() == 6
    if explicit_multiplier is not None:
        return is_sunday, q2(explicit_multiplier)
    if is_sunday:
        setting = get_salary_setting_for_month(db, worker_id, work_date.year, work_date.month)
        if setting is not None and setting.sunday_multiplier is not None:
            return True, q2(setting.sunday_multiplier)
        return True, Decimal("2.00")
    return False, Decimal("1.00")


def resolve_daily_rate_for_leave(
    db: Session,
    worker: Worker,
    year: int,
    month: int,
) -> Decimal:
    setting = get_salary_setting_for_month(db, worker.id, year, month)
    if setting is not None:
        rate = compute_setting_daily_rate(setting, worker.worker_type)
        if rate > 0:
            return rate
    if worker.worker_type == "tho_xay":
        recent_settings = db.scalars(
            select(SalarySetting)
            .where(SalarySetting.worker_id == worker.id, SalarySetting.daily_wage > 0)
            .order_by(SalarySetting.year.desc(), SalarySetting.month.desc())
        ).all()
        for candidate in recent_settings:
            if (candidate.year, candidate.month) <= (year, month):
                return q2(candidate.daily_wage)
    return Decimal("0.00")


def _evaluate_attendance_bonus(
    setting: SalarySetting | None,
    total_work_days: Decimal,
    total_paid_leave_days: Decimal,
    attendance_records: list[AttendanceRecord],
    leave_records: list[LeaveRecord],
) -> tuple[Decimal, bool, str]:
    if setting is None:
        return Decimal("0.00"), False, "Chưa cấu hình lương tháng này"
    if setting.worker_type_snapshot != "cong_nhan":
        return Decimal("0.00"), False, "Chế độ Thợ xây không áp dụng chuyên cần tự động"

    bonus_amount = q2(setting.attendance_bonus_amount)
    rule_type = setting.attendance_rule_type or "none"
    if rule_type == "none" or bonus_amount <= 0:
        return Decimal("0.00"), False, "Không áp dụng thưởng chuyên cần"

    if total_work_days <= 0 and total_paid_leave_days <= 0:
        return Decimal("0.00"), False, "Chưa có ngày công làm việc trong tháng"

    leave_dates = {lr.leave_date for lr in leave_records}
    absence_days = sum(
        (Decimal(lr.leave_days) for lr in leave_records if lr.counts_as_absence),
        Decimal("0"),
    ) + sum(
        (Decimal("1") for ar in attendance_records if Decimal(ar.work_units) == 0 and ar.work_date not in leave_dates),
        Decimal("0"),
    )

    has_bonus_deduct_leave = any(lr.bonus_impact == "deduct" for lr in leave_records)
    if has_bonus_deduct_leave:
        return Decimal("0.00"), False, "Không đạt: Có ngày nghỉ thuộc diện bị trừ/mất thưởng chuyên cần"

    if rule_type == "no_leave":
        if absence_days == 0:
            return bonus_amount, True, "Đạt: Không nghỉ ngày nào trong tháng"
        return Decimal("0.00"), False, f"Không đạt: Đã nghỉ {absence_days:g} ngày"

    if rule_type == "max_leave_days":
        max_days = Decimal(setting.attendance_max_leave_days or 0)
        if absence_days <= max_days:
            return bonus_amount, True, f"Đạt: Số ngày nghỉ ({absence_days:g}) ≤ mức tối đa ({max_days:g})"
        return Decimal("0.00"), False, f"Không đạt: Nghỉ {absence_days:g} ngày (tối đa {max_days:g})"

    if rule_type == "full_standard_days":
        std_days = Decimal(setting.standard_work_days or 0)
        effective_days = total_work_days + total_paid_leave_days
        if std_days > 0 and effective_days >= std_days:
            return bonus_amount, True, f"Đạt: Đủ {effective_days:g}/{std_days:g} ngày công tiêu chuẩn"
        return Decimal("0.00"), False, f"Không đạt: Mới đạt {effective_days:g}/{std_days:g} ngày công tiêu chuẩn"

    if rule_type == "custom":
        min_days = Decimal(setting.attendance_min_work_days or 0)
        max_days = Decimal(setting.attendance_max_leave_days or 0)
        if total_work_days >= min_days and absence_days <= max_days:
            return (
                bonus_amount,
                True,
                f"Đạt điều kiện riêng: {total_work_days:g} công (≥ {min_days:g}) và nghỉ {absence_days:g} ngày (≤ {max_days:g})",
            )
        return (
            Decimal("0.00"),
            False,
            f"Chưa đạt điều kiện riêng: hiện có {total_work_days:g} công (cần ≥ {min_days:g}), nghỉ {absence_days:g} ngày (tối đa {max_days:g})",
        )

    return Decimal("0.00"), False, "Chưa rõ điều kiện chuyên cần"


def recalculate_month_summary(db: Session, worker_id: int, year: int, month: int) -> MonthlySummary:
    setting = get_salary_setting_for_month(db, worker_id, year, month)

    attendance_records = db.scalars(
        select(AttendanceRecord).where(
            AttendanceRecord.worker_id == worker_id,
            AttendanceRecord.year == year,
            AttendanceRecord.month == month,
        )
    ).all()
    product_records = db.scalars(
        select(ProductWorkRecord).where(
            ProductWorkRecord.worker_id == worker_id,
            ProductWorkRecord.year == year,
            ProductWorkRecord.month == month,
        )
    ).all()
    allowances = db.scalars(
        select(Allowance).where(
            Allowance.worker_id == worker_id,
            Allowance.year == year,
            Allowance.month == month,
        )
    ).all()
    bonuses = db.scalars(
        select(Bonus).where(
            Bonus.worker_id == worker_id,
            Bonus.year == year,
            Bonus.month == month,
        )
    ).all()
    deductions = db.scalars(
        select(Deduction).where(
            Deduction.worker_id == worker_id,
            Deduction.year == year,
            Deduction.month == month,
        )
    ).all()
    leave_records = db.scalars(
        select(LeaveRecord).where(
            LeaveRecord.worker_id == worker_id,
            LeaveRecord.year == year,
            LeaveRecord.month == month,
        )
    ).all()
    advances = db.scalars(
        select(Advance).where(
            Advance.worker_id == worker_id,
            Advance.year == year,
            Advance.month == month,
        )
    ).all()

    total_work_days = q2(sum((Decimal(r.work_units) for r in attendance_records), Decimal("0")))
    sunday_work_days = q2(sum((Decimal(r.work_units) for r in attendance_records if r.is_sunday), Decimal("0")))
    total_paid_leave_days = q2(
        sum((Decimal(r.leave_days) for r in leave_records if r.salary_impact == "keep"), Decimal("0"))
    )
    total_unpaid_leave_days = q2(
        sum((Decimal(r.leave_days) for r in leave_records if r.salary_impact != "keep"), Decimal("0"))
    )
    total_product_quantity = q2(sum((Decimal(r.quantity) for r in product_records), Decimal("0")))

    daily_income = q2(sum((Decimal(r.base_amount) for r in attendance_records), Decimal("0")))
    sunday_income = q2(sum((Decimal(r.base_amount) for r in attendance_records if r.is_sunday), Decimal("0")))
    paid_leave_income = q2(sum((Decimal(r.paid_leave_amount) for r in leave_records), Decimal("0")))
    product_income = q2(sum((Decimal(r.total_amount) for r in product_records), Decimal("0")))

    # Phụ cấp thâm niên (cố định + tăng theo số năm làm việc) cho Công nhân
    seniority_allowance_total = Decimal("0.00")
    if setting is not None and setting.worker_type_snapshot == "cong_nhan":
        seniority_allowance_total = q2(
            Decimal(setting.seniority_fixed_allowance)
            + (Decimal(setting.seniority_years) * Decimal(setting.seniority_per_year_amount))
        )

    other_allowances_total = q2(sum((Decimal(a.amount) for a in allowances), Decimal("0")))

    # Khấu trừ phụ cấp khi nghỉ
    leave_allowance_deduction = Decimal("0.00")
    flagged_allowances = sum((Decimal(a.amount) for a in allowances if a.affected_by_leave), Decimal("0"))
    pro_rata_pool = flagged_allowances + seniority_allowance_total
    if pro_rata_pool == 0:
        pro_rata_pool = other_allowances_total

    std_days = Decimal(setting.standard_work_days) if (setting and setting.standard_work_days) else Decimal("0")
    for lr in leave_records:
        if lr.allowance_impact == "deduct":
            if Decimal(lr.allowance_deduction_amount) > 0:
                leave_allowance_deduction += Decimal(lr.allowance_deduction_amount)
            elif std_days > 0 and pro_rata_pool > 0:
                leave_allowance_deduction += q2((pro_rata_pool / std_days) * Decimal(lr.leave_days))
    max_allowance_pool = seniority_allowance_total + other_allowances_total
    leave_allowance_deduction = q2(min(max_allowance_pool, leave_allowance_deduction))
    total_allowances = q2(max(Decimal("0"), max_allowance_pool - leave_allowance_deduction))

    # Thưởng chuyên cần & thưởng khác
    attendance_bonus_earned, attendance_bonus_qualified, attendance_bonus_reason = _evaluate_attendance_bonus(
        setting, total_work_days, total_paid_leave_days, attendance_records, leave_records
    )
    other_bonuses_total = q2(sum((Decimal(b.amount) for b in bonuses), Decimal("0")))

    leave_bonus_deduction = Decimal("0.00")
    for lr in leave_records:
        if lr.bonus_impact == "deduct" and Decimal(lr.bonus_deduction_amount) > 0:
            leave_bonus_deduction += Decimal(lr.bonus_deduction_amount)
    max_bonus_pool = attendance_bonus_earned + other_bonuses_total
    leave_bonus_deduction = q2(min(max_bonus_pool, leave_bonus_deduction))
    total_bonuses = q2(max(Decimal("0"), max_bonus_pool - leave_bonus_deduction))

    total_advances = q2(sum((Decimal(adv.amount) for adv in advances), Decimal("0")))
    total_deductions = q2(sum((Decimal(d.amount) for d in deductions), Decimal("0")))

    gross_income = q2(daily_income + paid_leave_income + product_income + total_allowances + total_bonuses)
    net_income = q2(gross_income - total_advances - total_deductions)

    summary = db.scalars(
        select(MonthlySummary).where(
            MonthlySummary.worker_id == worker_id,
            MonthlySummary.year == year,
            MonthlySummary.month == month,
        )
    ).first()
    if summary is None:
        summary = MonthlySummary(worker_id=worker_id, year=year, month=month)
        db.add(summary)

    summary.total_work_days = total_work_days
    summary.sunday_work_days = sunday_work_days
    summary.total_paid_leave_days = total_paid_leave_days
    summary.total_unpaid_leave_days = total_unpaid_leave_days
    summary.total_product_quantity = total_product_quantity
    summary.daily_income = daily_income
    summary.sunday_income = sunday_income
    summary.paid_leave_income = paid_leave_income
    summary.product_income = product_income
    summary.seniority_allowance_total = seniority_allowance_total
    summary.other_allowances_total = other_allowances_total
    summary.leave_allowance_deduction = leave_allowance_deduction
    summary.total_allowances = total_allowances
    summary.attendance_bonus_earned = attendance_bonus_earned
    summary.attendance_bonus_qualified = attendance_bonus_qualified
    summary.attendance_bonus_reason = attendance_bonus_reason
    summary.other_bonuses_total = other_bonuses_total
    summary.leave_bonus_deduction = leave_bonus_deduction
    summary.total_bonuses = total_bonuses
    summary.total_advances = total_advances
    summary.total_deductions = total_deductions
    summary.gross_income = gross_income
    summary.net_income = net_income

    db.commit()
    db.refresh(summary)
    recalculate_year_summary(db, worker_id, year)
    return summary


def recalculate_year_summary(db: Session, worker_id: int, year: int) -> YearlySummary:
    month_rows = db.scalars(
        select(MonthlySummary).where(
            MonthlySummary.worker_id == worker_id,
            MonthlySummary.year == year,
        )
    ).all()

    yearly = db.scalars(
        select(YearlySummary).where(
            YearlySummary.worker_id == worker_id,
            YearlySummary.year == year,
        )
    ).first()
    if yearly is None:
        yearly = YearlySummary(worker_id=worker_id, year=year)
        db.add(yearly)

    yearly.total_work_days = q2(sum((Decimal(m.total_work_days) for m in month_rows), Decimal("0")))
    yearly.total_product_quantity = q2(sum((Decimal(m.total_product_quantity) for m in month_rows), Decimal("0")))
    yearly.daily_income = q2(
        sum((Decimal(m.daily_income) + Decimal(m.paid_leave_income) for m in month_rows), Decimal("0"))
    )
    yearly.product_income = q2(sum((Decimal(m.product_income) for m in month_rows), Decimal("0")))
    yearly.total_allowances = q2(sum((Decimal(m.total_allowances) for m in month_rows), Decimal("0")))
    yearly.total_bonuses = q2(sum((Decimal(m.total_bonuses) for m in month_rows), Decimal("0")))
    yearly.total_advances = q2(sum((Decimal(m.total_advances) for m in month_rows), Decimal("0")))
    yearly.total_deductions = q2(sum((Decimal(m.total_deductions) for m in month_rows), Decimal("0")))
    yearly.gross_income = q2(sum((Decimal(m.gross_income) for m in month_rows), Decimal("0")))
    yearly.net_income = q2(sum((Decimal(m.net_income) for m in month_rows), Decimal("0")))

    db.commit()
    db.refresh(yearly)
    return yearly
