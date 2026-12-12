from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_active_worker
from app.api.records import build_timeline_items
from app.api.salary_settings import _to_salary_setting_out
from app.core.database import get_db
from app.models.models import (
    MonthlySummary,
    SalarySetting,
    YearlySummary,
)
from app.schemas.schemas import (
    DashboardOut,
    MonthlySummaryOut,
    WorkerOut,
    YearlyMonthItem,
    YearlySummaryOut,
)
from app.services.calculation import (
    compute_setting_daily_rate,
    get_salary_setting_for_month,
    q2,
    recalculate_month_summary,
    recalculate_year_summary,
)

router = APIRouter(prefix="/api", tags=["Tổng quan & Thống kê"])


@router.get("/dashboard", response_model=DashboardOut)
def get_dashboard(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    today = date.today()
    target_year = year or today.year
    target_month = month or today.month
    worker = get_active_worker(db, worker_id)

    summary = recalculate_month_summary(db, worker.id, target_year, target_month)
    setting = get_salary_setting_for_month(db, worker.id, target_year, target_month)
    setting_out = _to_salary_setting_out(setting) if setting else None

    needs_month_setup = False
    if worker.active_work_mode in ("daily", "combined"):
        if worker.worker_type == "cong_nhan":
            needs_month_setup = (
                setting is None
                or setting.standard_work_days is None
                or Decimal(setting.standard_work_days) <= 0
            )
        else:
            effective_rate = compute_setting_daily_rate(setting, "tho_xay")
            if effective_rate <= 0:
                recent = db.scalars(
                    select(SalarySetting)
                    .where(SalarySetting.worker_id == worker.id, SalarySetting.daily_wage > 0)
                    .order_by(SalarySetting.year.desc(), SalarySetting.month.desc())
                ).first()
                needs_month_setup = recent is None

    recent_records = build_timeline_items(db, worker.id, target_year, target_month)[:10]

    return DashboardOut(
        worker=WorkerOut.model_validate(worker),
        year=target_year,
        month=target_month,
        salary_setting=setting_out,
        summary=MonthlySummaryOut.model_validate(summary),
        recent_records=recent_records,
        needs_month_setup=needs_month_setup,
    )


@router.get("/stats/monthly")
def get_monthly_stats(
    year: int | None = None,
    month: int | None = None,
    worker_id: int | None = None,
    db: Session = Depends(get_db),
):
    today = date.today()
    target_year = year or today.year
    target_month = month or today.month
    worker = get_active_worker(db, worker_id)

    summary = recalculate_month_summary(db, worker.id, target_year, target_month)
    setting = get_salary_setting_for_month(db, worker.id, target_year, target_month)
    items = build_timeline_items(db, worker.id, target_year, target_month)

    return {
        "worker": WorkerOut.model_validate(worker),
        "year": target_year,
        "month": target_month,
        "salary_setting": _to_salary_setting_out(setting) if setting else None,
        "summary": MonthlySummaryOut.model_validate(summary),
        "items": items,
    }


@router.get("/stats/yearly", response_model=YearlySummaryOut)
def get_yearly_stats(
    year: int | None = None,
    worker_id: int | None = None,
    db: Session = Depends(get_db),
):
    today = date.today()
    target_year = year or today.year
    worker = get_active_worker(db, worker_id)

    # Đảm bảo tính lại các tháng có dữ liệu trong năm
    existing_months = db.scalars(
        select(MonthlySummary).where(
            MonthlySummary.worker_id == worker.id,
            MonthlySummary.year == target_year,
        )
    ).all()
    for ms in existing_months:
        recalculate_month_summary(db, worker.id, target_year, ms.month)

    yearly = recalculate_year_summary(db, worker.id, target_year)
    month_map = {
        ms.month: ms
        for ms in db.scalars(
            select(MonthlySummary).where(
                MonthlySummary.worker_id == worker.id,
                MonthlySummary.year == target_year,
            )
        ).all()
    }

    months_list: list[YearlyMonthItem] = []
    prev_net: Decimal | None = None

    for m in range(1, 13):
        ms = month_map.get(m)
        net_val = q2(ms.net_income) if ms else Decimal("0.00")
        change_val: Decimal | None = None
        change_pct: float | None = None
        if prev_net is not None:
            change_val = q2(net_val - prev_net)
            if prev_net > 0:
                change_pct = round(float((net_val - prev_net) / prev_net * 100), 1)
        prev_net = net_val

        months_list.append(
            YearlyMonthItem(
                month=m,
                month_label=f"T{m}",
                total_work_days=q2(ms.total_work_days) if ms else Decimal("0.00"),
                total_product_quantity=q2(ms.total_product_quantity) if ms else Decimal("0.00"),
                daily_income=q2(ms.daily_income) if ms else Decimal("0.00"),
                paid_leave_income=q2(ms.paid_leave_income) if ms else Decimal("0.00"),
                product_income=q2(ms.product_income) if ms else Decimal("0.00"),
                total_allowances=q2(ms.total_allowances) if ms else Decimal("0.00"),
                total_bonuses=q2(ms.total_bonuses) if ms else Decimal("0.00"),
                total_advances=q2(ms.total_advances) if ms else Decimal("0.00"),
                total_deductions=q2(ms.total_deductions) if ms else Decimal("0.00"),
                gross_income=q2(ms.gross_income) if ms else Decimal("0.00"),
                net_income=net_val,
                change_from_prev_month=change_val,
                change_percent_from_prev_month=change_pct,
            )
        )

    active_months = [
        item
        for item in months_list
        if item.gross_income > 0 or item.net_income != 0 or item.total_work_days > 0 or item.total_product_quantity > 0
    ]
    highest = max(active_months, key=lambda x: x.net_income) if active_months else None
    lowest = min(active_months, key=lambda x: x.net_income) if active_months else None
    avg_net = q2(yearly.net_income / Decimal(len(active_months))) if active_months else Decimal("0.00")

    years_set = {today.year, target_year}
    for yr in db.scalars(select(YearlySummary.year).where(YearlySummary.worker_id == worker.id)).all():
        years_set.add(yr)
    for yr in db.scalars(select(SalarySetting.year).where(SalarySetting.worker_id == worker.id)).all():
        years_set.add(yr)

    return YearlySummaryOut(
        worker_id=worker.id,
        year=target_year,
        total_work_days=q2(yearly.total_work_days),
        total_product_quantity=q2(yearly.total_product_quantity),
        daily_income=q2(yearly.daily_income),
        product_income=q2(yearly.product_income),
        total_allowances=q2(yearly.total_allowances),
        total_bonuses=q2(yearly.total_bonuses),
        total_advances=q2(yearly.total_advances),
        total_deductions=q2(yearly.total_deductions),
        gross_income=q2(yearly.gross_income),
        net_income=q2(yearly.net_income),
        average_monthly_net=avg_net,
        highest_month=highest,
        lowest_month=lowest,
        months=months_list,
        available_years=sorted(years_set, reverse=True),
    )
