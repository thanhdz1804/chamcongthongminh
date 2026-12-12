from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any
from fastapi import HTTPException
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.models.models import (
    Advance,
    Allowance,
    AttendanceRecord,
    Bonus,
    Deduction,
    LeavePolicy,
    LeaveRecord,
    MonthlySummary,
    Product,
    ProductWorkRecord,
    SalarySetting,
    WorkMode,
    Worker,
    YearlySummary,
)
from app.services.calculation import recalculate_month_summary
from app.services.seed import ensure_work_modes


def _serialize_val(val: Any) -> Any:
    if isinstance(val, Decimal):
        return str(val)
    if isinstance(val, (date, datetime)):
        return val.isoformat()
    return val


def _row_to_dict(row: Any, fields: list[str]) -> dict[str, Any]:
    return {field: _serialize_val(getattr(row, field)) for field in fields}


def export_full_backup(db: Session) -> dict[str, Any]:
    return {
        "schema_version": 1,
        "app": "SoGhiCong",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "data": {
            "work_modes": [
                _row_to_dict(r, ["code", "name", "description", "is_active"])
                for r in db.scalars(select(WorkMode)).all()
            ],
            "workers": [
                _row_to_dict(
                    r,
                    ["id", "name", "worker_type", "active_work_mode", "onboarding_completed", "created_at", "updated_at"],
                )
                for r in db.scalars(select(Worker).order_by(Worker.id)).all()
            ],
            "salary_settings": [
                _row_to_dict(
                    r,
                    [
                        "id",
                        "worker_id",
                        "year",
                        "month",
                        "worker_type_snapshot",
                        "monthly_base_salary",
                        "standard_work_days",
                        "auto_standard_days",
                        "sunday_multiplier",
                        "holiday_dates_json",
                        "daily_wage",
                        "seniority_fixed_allowance",
                        "seniority_years",
                        "seniority_per_year_amount",
                        "attendance_bonus_amount",
                        "attendance_rule_type",
                        "attendance_max_leave_days",
                        "attendance_min_work_days",
                        "attendance_custom_note",
                        "effective_date",
                        "note",
                    ],
                )
                for r in db.scalars(select(SalarySetting).order_by(SalarySetting.id)).all()
            ],
            "leave_policies": [
                _row_to_dict(
                    r,
                    [
                        "id",
                        "worker_id",
                        "leave_type",
                        "label",
                        "salary_impact",
                        "allowance_impact",
                        "bonus_impact",
                        "counts_as_absence_for_attendance",
                        "is_custom",
                    ],
                )
                for r in db.scalars(select(LeavePolicy).order_by(LeavePolicy.id)).all()
            ],
            "products": [
                _row_to_dict(
                    r,
                    ["id", "worker_id", "name", "code", "unit_price", "unit", "note", "is_active"],
                )
                for r in db.scalars(select(Product).order_by(Product.id)).all()
            ],
            "attendance_records": [
                _row_to_dict(
                    r,
                    [
                        "id",
                        "worker_id",
                        "work_date",
                        "year",
                        "month",
                        "worker_type_snapshot",
                        "work_units",
                        "daily_rate_snapshot",
                        "is_sunday",
                        "multiplier",
                        "base_amount",
                        "is_custom_units",
                        "note",
                    ],
                )
                for r in db.scalars(select(AttendanceRecord).order_by(AttendanceRecord.id)).all()
            ],
            "product_work_records": [
                _row_to_dict(
                    r,
                    [
                        "id",
                        "worker_id",
                        "product_id",
                        "work_date",
                        "year",
                        "month",
                        "product_name_snapshot",
                        "product_code_snapshot",
                        "unit_snapshot",
                        "unit_price_snapshot",
                        "quantity",
                        "total_amount",
                        "note",
                    ],
                )
                for r in db.scalars(select(ProductWorkRecord).order_by(ProductWorkRecord.id)).all()
            ],
            "allowances": [
                _row_to_dict(
                    r,
                    ["id", "worker_id", "record_date", "year", "month", "name", "category", "amount", "affected_by_leave", "note"],
                )
                for r in db.scalars(select(Allowance).order_by(Allowance.id)).all()
            ],
            "bonuses": [
                _row_to_dict(
                    r,
                    ["id", "worker_id", "record_date", "year", "month", "name", "category", "amount", "affected_by_leave", "note"],
                )
                for r in db.scalars(select(Bonus).order_by(Bonus.id)).all()
            ],
            "deductions": [
                _row_to_dict(
                    r,
                    ["id", "worker_id", "record_date", "year", "month", "name", "category", "amount", "note"],
                )
                for r in db.scalars(select(Deduction).order_by(Deduction.id)).all()
            ],
            "leave_records": [
                _row_to_dict(
                    r,
                    [
                        "id",
                        "worker_id",
                        "leave_date",
                        "year",
                        "month",
                        "leave_type",
                        "custom_leave_name",
                        "leave_days",
                        "daily_rate_snapshot",
                        "paid_leave_amount",
                        "salary_impact",
                        "allowance_impact",
                        "bonus_impact",
                        "counts_as_absence",
                        "allowance_deduction_amount",
                        "bonus_deduction_amount",
                        "note",
                    ],
                )
                for r in db.scalars(select(LeaveRecord).order_by(LeaveRecord.id)).all()
            ],
            "advances": [
                _row_to_dict(
                    r,
                    ["id", "worker_id", "advance_date", "year", "month", "amount", "note"],
                )
                for r in db.scalars(select(Advance).order_by(Advance.id)).all()
            ],
        },
    }


def _parse_date(val: str | None) -> date | None:
    if not val:
        return None
    return date.fromisoformat(val[:10])


def _parse_dec(val: Any, default: str = "0") -> Decimal:
    if val is None:
        return Decimal(default)
    return Decimal(str(val))


def restore_full_backup(db: Session, payload: dict[str, Any]) -> dict[str, int]:
    if not isinstance(payload, dict) or "data" not in payload or not isinstance(payload["data"], dict):
        raise HTTPException(status_code=400, detail="Tệp sao lưu không đúng định dạng Sổ Ghi Công.")

    data = payload["data"]
    workers_data = data.get("workers", [])
    if not workers_data:
        raise HTTPException(status_code=400, detail="Tệp sao lưu không có dữ liệu người lao động.")

    try:
        # Clear existing data cleanly in dependency order inside transaction
        for model in (
            YearlySummary,
            MonthlySummary,
            Advance,
            LeaveRecord,
            Deduction,
            Bonus,
            Allowance,
            ProductWorkRecord,
            AttendanceRecord,
            Product,
            LeavePolicy,
            SalarySetting,
            Worker,
        ):
            db.execute(delete(model))
        db.flush()

        ensure_work_modes(db)

        for item in workers_data:
            db.add(
                Worker(
                    id=item["id"],
                    name=item["name"],
                    worker_type=item["worker_type"],
                    active_work_mode=item["active_work_mode"],
                    onboarding_completed=bool(item.get("onboarding_completed", True)),
                )
            )
        db.flush()

        months_to_recalc: set[tuple[int, int, int]] = set()

        for item in data.get("salary_settings", []):
            db.add(
                SalarySetting(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    year=item["year"],
                    month=item["month"],
                    worker_type_snapshot=item["worker_type_snapshot"],
                    monthly_base_salary=_parse_dec(item.get("monthly_base_salary")),
                    standard_work_days=_parse_dec(item["standard_work_days"])
                    if item.get("standard_work_days") is not None
                    else None,
                    auto_standard_days=bool(item.get("auto_standard_days", True)),
                    sunday_multiplier=_parse_dec(item.get("sunday_multiplier", "2.00")),
                    holiday_dates_json=item.get("holiday_dates_json"),
                    daily_wage=_parse_dec(item.get("daily_wage")),
                    seniority_fixed_allowance=_parse_dec(item.get("seniority_fixed_allowance")),
                    seniority_years=_parse_dec(item.get("seniority_years")),
                    seniority_per_year_amount=_parse_dec(item.get("seniority_per_year_amount")),
                    attendance_bonus_amount=_parse_dec(item.get("attendance_bonus_amount")),
                    attendance_rule_type=item.get("attendance_rule_type", "no_leave"),
                    attendance_max_leave_days=_parse_dec(item.get("attendance_max_leave_days")),
                    attendance_min_work_days=_parse_dec(item.get("attendance_min_work_days")),
                    attendance_custom_note=item.get("attendance_custom_note"),
                    effective_date=_parse_date(item.get("effective_date")),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("leave_policies", []):
            db.add(
                LeavePolicy(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    leave_type=item["leave_type"],
                    label=item["label"],
                    salary_impact=item["salary_impact"],
                    allowance_impact=item["allowance_impact"],
                    bonus_impact=item["bonus_impact"],
                    counts_as_absence_for_attendance=bool(item.get("counts_as_absence_for_attendance", True)),
                    is_custom=bool(item.get("is_custom", False)),
                )
            )

        for item in data.get("products", []):
            db.add(
                Product(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    name=item["name"],
                    code=item.get("code"),
                    unit_price=_parse_dec(item["unit_price"]),
                    unit=item.get("unit", "cái"),
                    note=item.get("note"),
                    is_active=bool(item.get("is_active", True)),
                )
            )
        db.flush()

        for item in data.get("attendance_records", []):
            wd = _parse_date(item["work_date"])
            is_sun = bool(item.get("is_sunday", wd.weekday() == 6 if wd else False))
            mult = _parse_dec(item.get("multiplier"), "2.00" if is_sun else "1.00")
            db.add(
                AttendanceRecord(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    work_date=wd,
                    year=item["year"],
                    month=item["month"],
                    worker_type_snapshot=item["worker_type_snapshot"],
                    work_units=_parse_dec(item["work_units"]),
                    daily_rate_snapshot=_parse_dec(item["daily_rate_snapshot"]),
                    is_sunday=is_sun,
                    multiplier=mult,
                    base_amount=_parse_dec(item["base_amount"]),
                    is_custom_units=bool(item.get("is_custom_units", False)),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("product_work_records", []):
            db.add(
                ProductWorkRecord(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    product_id=item.get("product_id"),
                    work_date=_parse_date(item["work_date"]),
                    year=item["year"],
                    month=item["month"],
                    product_name_snapshot=item["product_name_snapshot"],
                    product_code_snapshot=item.get("product_code_snapshot"),
                    unit_snapshot=item["unit_snapshot"],
                    unit_price_snapshot=_parse_dec(item["unit_price_snapshot"]),
                    quantity=_parse_dec(item["quantity"]),
                    total_amount=_parse_dec(item["total_amount"]),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("allowances", []):
            db.add(
                Allowance(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    record_date=_parse_date(item["record_date"]),
                    year=item["year"],
                    month=item["month"],
                    name=item["name"],
                    category=item.get("category", "khac"),
                    amount=_parse_dec(item["amount"]),
                    affected_by_leave=bool(item.get("affected_by_leave", False)),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("bonuses", []):
            db.add(
                Bonus(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    record_date=_parse_date(item["record_date"]),
                    year=item["year"],
                    month=item["month"],
                    name=item["name"],
                    category=item.get("category", "khac"),
                    amount=_parse_dec(item["amount"]),
                    affected_by_leave=bool(item.get("affected_by_leave", False)),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("deductions", []):
            db.add(
                Deduction(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    record_date=_parse_date(item["record_date"]),
                    year=item["year"],
                    month=item["month"],
                    name=item["name"],
                    category=item.get("category", "khac"),
                    amount=_parse_dec(item["amount"]),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("leave_records", []):
            db.add(
                LeaveRecord(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    leave_date=_parse_date(item["leave_date"]),
                    year=item["year"],
                    month=item["month"],
                    leave_type=item["leave_type"],
                    custom_leave_name=item.get("custom_leave_name"),
                    leave_days=_parse_dec(item.get("leave_days", "1.0")),
                    daily_rate_snapshot=_parse_dec(item.get("daily_rate_snapshot")),
                    paid_leave_amount=_parse_dec(item.get("paid_leave_amount")),
                    salary_impact=item.get("salary_impact", "deduct"),
                    allowance_impact=item.get("allowance_impact", "keep"),
                    bonus_impact=item.get("bonus_impact", "deduct"),
                    counts_as_absence=bool(item.get("counts_as_absence", True)),
                    allowance_deduction_amount=_parse_dec(item.get("allowance_deduction_amount")),
                    bonus_deduction_amount=_parse_dec(item.get("bonus_deduction_amount")),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        for item in data.get("advances", []):
            db.add(
                Advance(
                    id=item["id"],
                    worker_id=item["worker_id"],
                    advance_date=_parse_date(item["advance_date"]),
                    year=item["year"],
                    month=item["month"],
                    amount=_parse_dec(item["amount"]),
                    note=item.get("note"),
                )
            )
            months_to_recalc.add((item["worker_id"], item["year"], item["month"]))

        db.commit()

        # Sync PostgreSQL sequences so subsequent inserts get safe IDs
        if db.bind and db.bind.dialect.name == "postgresql":
            for table in [
                "workers",
                "salary_settings",
                "leave_policies",
                "products",
                "attendance_records",
                "product_work_records",
                "allowances",
                "bonuses",
                "deductions",
                "leave_records",
                "advances",
            ]:
                db.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT MAX(id) FROM {table}), 1), true)"
                    )
                )
            db.commit()

        for worker_id, y, m in sorted(months_to_recalc):
            recalculate_month_summary(db, worker_id, y, m)

        return {
            "workers": len(workers_data),
            "attendance_records": len(data.get("attendance_records", [])),
            "product_work_records": len(data.get("product_work_records", [])),
            "products": len(data.get("products", [])),
            "leave_records": len(data.get("leave_records", [])),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Không thể khôi phục dữ liệu: {exc}") from exc
