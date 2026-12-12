from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_active_worker
from app.core.database import get_db
from app.models.models import (
    Advance,
    Allowance,
    AttendanceRecord,
    Bonus,
    Deduction,
    LeavePolicy,
    LeaveRecord,
    Product,
    ProductWorkRecord,
)
from app.schemas.schemas import (
    AdvanceCreate,
    AdvanceOut,
    AdvanceUpdate,
    AllowanceCreate,
    AllowanceOut,
    AllowanceUpdate,
    AttendanceCreate,
    AttendanceOut,
    AttendanceUpdate,
    BonusCreate,
    BonusOut,
    BonusUpdate,
    DailyEntryBatchCreate,
    DeductionCreate,
    DeductionOut,
    DeductionUpdate,
    LeaveRecordCreate,
    LeaveRecordOut,
    LeaveRecordUpdate,
    MonthlySummaryOut,
    ProductWorkCreate,
    ProductWorkOut,
    ProductWorkUpdate,
    TimelineItem,
)
from app.services.calculation import (
    q2,
    recalculate_month_summary,
    resolve_attendance_multiplier,
    resolve_daily_rate_for_entry,
    resolve_daily_rate_for_leave,
)
from app.services.seed import ensure_default_leave_policies

router = APIRouter(prefix="/api", tags=["Ghi công & Nhật ký"])

LEAVE_LABELS = {
    "nghi_phep": "Nghỉ phép",
    "nghi_khong_phep": "Nghỉ không phép",
    "nghi_om": "Nghỉ ốm",
    "nghi_viec_rieng": "Nghỉ việc riêng",
    "nghi_nua_ngay": "Nghỉ nửa ngày",
}


def _fmt_num(val) -> str:
    num = float(val or 0)
    if num.is_integer():
        return str(int(num))
    return f"{num:g}".replace(".", ",")


def _fmt_vnd(val) -> str:
    return f"{round(float(val or 0)):,}".replace(",", ".") + " đ"


def build_timeline_items(
    db: Session,
    worker_id: int,
    year: int | None = None,
    month: int | None = None,
    record_type: str | None = None,
    search: str | None = None,
) -> list[TimelineItem]:
    items: list[TimelineItem] = []

    policies = {
        lp.leave_type: lp.label
        for lp in db.scalars(select(LeavePolicy).where(LeavePolicy.worker_id == worker_id)).all()
    }

    if record_type in (None, "", "all", "attendance"):
        stmt = select(AttendanceRecord).where(AttendanceRecord.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(AttendanceRecord.year == year)
        if month is not None:
            stmt = stmt.where(AttendanceRecord.month == month)
        for r in db.scalars(stmt).all():
            role_label = "Công nhân" if r.worker_type_snapshot == "cong_nhan" else "Thợ xây"
            mult = Decimal(r.multiplier or Decimal("1"))
            mult_label = f" · Chủ nhật (lương x{_fmt_num(mult)})" if r.is_sunday else (
                f" · Hệ số x{_fmt_num(mult)}" if mult != Decimal("1") else ""
            )
            title_suffix = f" (Chủ nhật x{_fmt_num(mult)})" if r.is_sunday else ""
            items.append(
                TimelineItem(
                    record_type="attendance",
                    id=r.id,
                    record_date=r.work_date,
                    title=f"Chấm công: {_fmt_num(r.work_units)} công{title_suffix}",
                    subtitle=f"{role_label} · Đơn giá {_fmt_vnd(r.daily_rate_snapshot)}/công{mult_label}",
                    quantity_label=f"{_fmt_num(r.work_units)} công",
                    amount=r.base_amount,
                    is_positive=True,
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "work_date": r.work_date.isoformat(),
                        "work_units": float(r.work_units),
                        "daily_rate_snapshot": float(r.daily_rate_snapshot),
                        "is_sunday": r.is_sunday,
                        "multiplier": float(mult),
                        "base_amount": float(r.base_amount),
                        "is_custom_units": r.is_custom_units,
                        "note": r.note,
                    },
                )
            )

    if record_type in (None, "", "all", "product"):
        stmt = select(ProductWorkRecord).where(ProductWorkRecord.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(ProductWorkRecord.year == year)
        if month is not None:
            stmt = stmt.where(ProductWorkRecord.month == month)
        for r in db.scalars(stmt).all():
            code_txt = f" ({r.product_code_snapshot})" if r.product_code_snapshot else ""
            items.append(
                TimelineItem(
                    record_type="product",
                    id=r.id,
                    record_date=r.work_date,
                    title=f"Sản phẩm: {r.product_name_snapshot}{code_txt}",
                    subtitle=f"{_fmt_num(r.quantity)} {r.unit_snapshot} × {_fmt_vnd(r.unit_price_snapshot)}",
                    quantity_label=f"{_fmt_num(r.quantity)} {r.unit_snapshot}",
                    amount=r.total_amount,
                    is_positive=True,
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "product_id": r.product_id,
                        "work_date": r.work_date.isoformat(),
                        "product_name_snapshot": r.product_name_snapshot,
                        "unit_snapshot": r.unit_snapshot,
                        "unit_price_snapshot": float(r.unit_price_snapshot),
                        "quantity": float(r.quantity),
                        "total_amount": float(r.total_amount),
                        "note": r.note,
                    },
                )
            )

    if record_type in (None, "", "all", "leave"):
        stmt = select(LeaveRecord).where(LeaveRecord.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(LeaveRecord.year == year)
        if month is not None:
            stmt = stmt.where(LeaveRecord.month == month)
        for r in db.scalars(stmt).all():
            label = r.custom_leave_name or policies.get(r.leave_type) or LEAVE_LABELS.get(r.leave_type, r.leave_type)
            salary_txt = "Giữ lương" if r.salary_impact == "keep" else "Trừ lương"
            items.append(
                TimelineItem(
                    record_type="leave",
                    id=r.id,
                    record_date=r.leave_date,
                    title=f"Nghỉ làm: {label}",
                    subtitle=f"{_fmt_num(r.leave_days)} ngày · {salary_txt}",
                    quantity_label=f"{_fmt_num(r.leave_days)} ngày",
                    amount=r.paid_leave_amount,
                    is_positive=r.salary_impact == "keep",
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "leave_date": r.leave_date.isoformat(),
                        "leave_type": r.leave_type,
                        "custom_leave_name": r.custom_leave_name,
                        "leave_days": float(r.leave_days),
                        "salary_impact": r.salary_impact,
                        "allowance_impact": r.allowance_impact,
                        "bonus_impact": r.bonus_impact,
                        "counts_as_absence": r.counts_as_absence,
                        "allowance_deduction_amount": float(r.allowance_deduction_amount),
                        "bonus_deduction_amount": float(r.bonus_deduction_amount),
                        "paid_leave_amount": float(r.paid_leave_amount),
                        "note": r.note,
                    },
                )
            )

    if record_type in (None, "", "all", "allowance"):
        stmt = select(Allowance).where(Allowance.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(Allowance.year == year)
        if month is not None:
            stmt = stmt.where(Allowance.month == month)
        for r in db.scalars(stmt).all():
            items.append(
                TimelineItem(
                    record_type="allowance",
                    id=r.id,
                    record_date=r.record_date,
                    title=f"Phụ cấp: {r.name}",
                    subtitle="Có tính giảm khi nghỉ" if r.affected_by_leave else "Không trừ khi nghỉ",
                    quantity_label="Phụ cấp",
                    amount=r.amount,
                    is_positive=True,
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "record_date": r.record_date.isoformat(),
                        "name": r.name,
                        "category": r.category,
                        "amount": float(r.amount),
                        "affected_by_leave": r.affected_by_leave,
                        "note": r.note,
                    },
                )
            )

    if record_type in (None, "", "all", "bonus"):
        stmt = select(Bonus).where(Bonus.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(Bonus.year == year)
        if month is not None:
            stmt = stmt.where(Bonus.month == month)
        for r in db.scalars(stmt).all():
            items.append(
                TimelineItem(
                    record_type="bonus",
                    id=r.id,
                    record_date=r.record_date,
                    title=f"Thưởng: {r.name}",
                    subtitle="Khoản thưởng thêm",
                    quantity_label="Thưởng",
                    amount=r.amount,
                    is_positive=True,
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "record_date": r.record_date.isoformat(),
                        "name": r.name,
                        "category": r.category,
                        "amount": float(r.amount),
                        "affected_by_leave": r.affected_by_leave,
                        "note": r.note,
                    },
                )
            )

    if record_type in (None, "", "all", "deduction"):
        stmt = select(Deduction).where(Deduction.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(Deduction.year == year)
        if month is not None:
            stmt = stmt.where(Deduction.month == month)
        for r in db.scalars(stmt).all():
            items.append(
                TimelineItem(
                    record_type="deduction",
                    id=r.id,
                    record_date=r.record_date,
                    title=f"Khấu trừ: {r.name}",
                    subtitle="Khoản trừ lương",
                    quantity_label="Khấu trừ",
                    amount=r.amount,
                    is_positive=False,
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "record_date": r.record_date.isoformat(),
                        "name": r.name,
                        "category": r.category,
                        "amount": float(r.amount),
                        "note": r.note,
                    },
                )
            )

    if record_type in (None, "", "all", "advance"):
        stmt = select(Advance).where(Advance.worker_id == worker_id)
        if year is not None:
            stmt = stmt.where(Advance.year == year)
        if month is not None:
            stmt = stmt.where(Advance.month == month)
        for r in db.scalars(stmt).all():
            items.append(
                TimelineItem(
                    record_type="advance",
                    id=r.id,
                    record_date=r.advance_date,
                    title="Tiền ứng trước",
                    subtitle="Đã tạm ứng",
                    quantity_label="Ứng trước",
                    amount=r.amount,
                    is_positive=False,
                    note=r.note,
                    raw_data={
                        "id": r.id,
                        "advance_date": r.advance_date.isoformat(),
                        "amount": float(r.amount),
                        "note": r.note,
                    },
                )
            )

    if search:
        kw = search.strip().lower()
        items = [
            it
            for it in items
            if kw in it.title.lower()
            or (it.subtitle and kw in it.subtitle.lower())
            or (it.note and kw in it.note.lower())
        ]

    items.sort(key=lambda x: (x.record_date, x.id), reverse=True)
    return items


@router.get("/history", response_model=list[TimelineItem])
def get_history(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    record_type: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    return build_timeline_items(db, worker.id, year, month, record_type, search)


# --- Batch Daily Entry ---
@router.post("/records/daily-batch")
def create_daily_batch(payload: DailyEntryBatchCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    ensure_default_leave_policies(db, worker.id)
    y, m = payload.entry_date.year, payload.entry_date.month

    has_any_item = (
        payload.work_units is not None
        or payload.leave_type is not None
        or len(payload.products) > 0
        or len(payload.allowances) > 0
        or len(payload.bonuses) > 0
        or len(payload.deductions) > 0
        or payload.advance_amount is not None
    )
    if not has_any_item:
        raise HTTPException(status_code=400, detail="Vui lòng nhập ít nhất một thông tin để lưu vào sổ.")

    created_counts = {
        "attendance": 0,
        "leave": 0,
        "products": 0,
        "allowances": 0,
        "bonuses": 0,
        "deductions": 0,
        "advances": 0,
    }

    if payload.work_units is not None and payload.work_mode in ("daily", "combined"):
        daily_rate, type_snap = resolve_daily_rate_for_entry(db, worker, y, m, payload.daily_rate_override)
        is_sun, mult = resolve_attendance_multiplier(db, worker.id, payload.entry_date, payload.multiplier)
        base_amount = q2(payload.work_units * daily_rate * mult)
        db.add(
            AttendanceRecord(
                worker_id=worker.id,
                work_date=payload.entry_date,
                year=y,
                month=m,
                worker_type_snapshot=type_snap,
                work_units=q2(payload.work_units),
                daily_rate_snapshot=daily_rate,
                is_sunday=is_sun,
                multiplier=mult,
                base_amount=base_amount,
                is_custom_units=payload.is_custom_units,
                note=payload.attendance_note,
            )
        )
        created_counts["attendance"] += 1

    if payload.leave_type is not None:
        policy = db.scalars(
            select(LeavePolicy).where(
                LeavePolicy.worker_id == worker.id,
                LeavePolicy.leave_type == payload.leave_type,
            )
        ).first()
        leave_days = payload.leave_days or (Decimal("0.5") if payload.leave_type == "nghi_nua_ngay" else Decimal("1.0"))
        salary_impact = payload.leave_salary_impact or (policy.salary_impact if policy else "deduct")
        allowance_impact = payload.leave_allowance_impact or (policy.allowance_impact if policy else "keep")
        bonus_impact = payload.leave_bonus_impact or (policy.bonus_impact if policy else "deduct")
        counts_as_absence = policy.counts_as_absence_for_attendance if policy else True

        daily_rate = resolve_daily_rate_for_leave(db, worker, y, m)
        paid_leave_amount = q2(leave_days * daily_rate) if salary_impact == "keep" else Decimal("0.00")

        db.add(
            LeaveRecord(
                worker_id=worker.id,
                leave_date=payload.entry_date,
                year=y,
                month=m,
                leave_type=payload.leave_type,
                custom_leave_name=payload.custom_leave_name,
                leave_days=q2(leave_days),
                daily_rate_snapshot=daily_rate,
                paid_leave_amount=paid_leave_amount,
                salary_impact=salary_impact,
                allowance_impact=allowance_impact,
                bonus_impact=bonus_impact,
                counts_as_absence=counts_as_absence,
                allowance_deduction_amount=q2(payload.leave_allowance_deduction_amount),
                bonus_deduction_amount=q2(payload.leave_bonus_deduction_amount),
                note=payload.leave_note,
            )
        )
        created_counts["leave"] += 1

    if payload.products and payload.work_mode in ("product", "combined"):
        for item in payload.products:
            product = db.get(Product, item.product_id)
            if product is None or product.worker_id != worker.id:
                raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm #{item.product_id}.")
            unit_price = q2(product.unit_price)
            total_amount = q2(item.quantity * unit_price)
            db.add(
                ProductWorkRecord(
                    worker_id=worker.id,
                    product_id=product.id,
                    work_date=payload.entry_date,
                    year=y,
                    month=m,
                    product_name_snapshot=product.name,
                    product_code_snapshot=product.code,
                    unit_snapshot=product.unit,
                    unit_price_snapshot=unit_price,
                    quantity=q2(item.quantity),
                    total_amount=total_amount,
                    note=item.note,
                )
            )
            created_counts["products"] += 1

    for alw in payload.allowances:
        db.add(
            Allowance(
                worker_id=worker.id,
                record_date=payload.entry_date,
                year=y,
                month=m,
                name=alw.name.strip(),
                category=alw.category,
                amount=q2(alw.amount),
                affected_by_leave=alw.affected_by_leave,
                note=alw.note,
            )
        )
        created_counts["allowances"] += 1

    for bon in payload.bonuses:
        db.add(
            Bonus(
                worker_id=worker.id,
                record_date=payload.entry_date,
                year=y,
                month=m,
                name=bon.name.strip(),
                category=bon.category,
                amount=q2(bon.amount),
                affected_by_leave=bon.affected_by_leave,
                note=bon.note,
            )
        )
        created_counts["bonuses"] += 1

    for ded in payload.deductions:
        db.add(
            Deduction(
                worker_id=worker.id,
                record_date=payload.entry_date,
                year=y,
                month=m,
                name=ded.name.strip(),
                category=ded.category,
                amount=q2(ded.amount),
                note=ded.note,
            )
        )
        created_counts["deductions"] += 1

    if payload.advance_amount is not None:
        db.add(
            Advance(
                worker_id=worker.id,
                advance_date=payload.entry_date,
                year=y,
                month=m,
                amount=q2(payload.advance_amount),
                note=payload.advance_note,
            )
        )
        created_counts["advances"] += 1

    db.commit()
    summary = recalculate_month_summary(db, worker.id, y, m)
    return {
        "message": "Đã lưu ghi công vào sổ thành công.",
        "created": created_counts,
        "summary": MonthlySummaryOut.model_validate(summary),
    }


# --- Attendance CRUD ---
@router.get("/attendance", response_model=list[AttendanceOut])
def list_attendance(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(AttendanceRecord).where(AttendanceRecord.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(AttendanceRecord.year == year)
    if month is not None:
        stmt = stmt.where(AttendanceRecord.month == month)
    return db.scalars(stmt.order_by(AttendanceRecord.work_date.desc(), AttendanceRecord.id.desc())).all()


@router.post("/attendance", response_model=AttendanceOut, status_code=201)
def create_attendance(payload: AttendanceCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    y, m = payload.work_date.year, payload.work_date.month
    daily_rate, type_snap = resolve_daily_rate_for_entry(db, worker, y, m, payload.daily_rate_override)
    is_sun, mult = resolve_attendance_multiplier(db, worker.id, payload.work_date, payload.multiplier)
    rec = AttendanceRecord(
        worker_id=worker.id,
        work_date=payload.work_date,
        year=y,
        month=m,
        worker_type_snapshot=type_snap,
        work_units=q2(payload.work_units),
        daily_rate_snapshot=daily_rate,
        is_sunday=is_sun,
        multiplier=mult,
        base_amount=q2(payload.work_units * daily_rate * mult),
        is_custom_units=payload.is_custom_units,
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/attendance/{record_id}", response_model=AttendanceOut)
def update_attendance(record_id: int, payload: AttendanceUpdate, db: Session = Depends(get_db)):
    rec = db.get(AttendanceRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi ngày công.")

    old_y, old_m, old_is_sunday = rec.year, rec.month, rec.is_sunday
    if payload.work_date is not None:
        rec.work_date = payload.work_date
        rec.year = payload.work_date.year
        rec.month = payload.work_date.month
        rec.is_sunday = payload.work_date.weekday() == 6
        if payload.multiplier is None and rec.is_sunday != old_is_sunday:
            _, rec.multiplier = resolve_attendance_multiplier(db, rec.worker_id, rec.work_date, None)
    if payload.work_units is not None:
        rec.work_units = q2(payload.work_units)
    if payload.daily_rate_snapshot is not None:
        rec.daily_rate_snapshot = q2(payload.daily_rate_snapshot)
    if payload.multiplier is not None:
        rec.multiplier = q2(payload.multiplier)
    if payload.is_custom_units is not None:
        rec.is_custom_units = payload.is_custom_units
    if payload.note is not None:
        rec.note = payload.note

    rec.base_amount = q2(Decimal(rec.work_units) * Decimal(rec.daily_rate_snapshot) * Decimal(rec.multiplier))
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/attendance/{record_id}")
def delete_attendance(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(AttendanceRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi ngày công.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa bản ghi ngày công."}


# --- Product Work CRUD ---
@router.get("/product-work", response_model=list[ProductWorkOut])
def list_product_work(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(ProductWorkRecord).where(ProductWorkRecord.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(ProductWorkRecord.year == year)
    if month is not None:
        stmt = stmt.where(ProductWorkRecord.month == month)
    return db.scalars(stmt.order_by(ProductWorkRecord.work_date.desc(), ProductWorkRecord.id.desc())).all()


@router.post("/product-work", response_model=ProductWorkOut, status_code=201)
def create_product_work(payload: ProductWorkCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    product = db.get(Product, payload.product_id)
    if product is None or product.worker_id != worker.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm.")

    y, m = payload.work_date.year, payload.work_date.month
    unit_price = q2(product.unit_price)
    rec = ProductWorkRecord(
        worker_id=worker.id,
        product_id=product.id,
        work_date=payload.work_date,
        year=y,
        month=m,
        product_name_snapshot=product.name,
        product_code_snapshot=product.code,
        unit_snapshot=product.unit,
        unit_price_snapshot=unit_price,
        quantity=q2(payload.quantity),
        total_amount=q2(payload.quantity * unit_price),
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/product-work/{record_id}", response_model=ProductWorkOut)
def update_product_work(record_id: int, payload: ProductWorkUpdate, db: Session = Depends(get_db)):
    rec = db.get(ProductWorkRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi sản phẩm.")

    old_y, old_m = rec.year, rec.month
    if payload.product_id is not None and payload.product_id != rec.product_id:
        product = db.get(Product, payload.product_id)
        if product is None or product.worker_id != rec.worker_id:
            raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm mới.")
        rec.product_id = product.id
        rec.product_name_snapshot = product.name
        rec.product_code_snapshot = product.code
        rec.unit_snapshot = product.unit
        rec.unit_price_snapshot = q2(product.unit_price)

    if payload.work_date is not None:
        rec.work_date = payload.work_date
        rec.year = payload.work_date.year
        rec.month = payload.work_date.month
    if payload.quantity is not None:
        rec.quantity = q2(payload.quantity)
    if payload.note is not None:
        rec.note = payload.note

    # Sử dụng đơn giá đã lưu tại thời điểm ghi nhận
    rec.total_amount = q2(Decimal(rec.quantity) * Decimal(rec.unit_price_snapshot))
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/product-work/{record_id}")
def delete_product_work(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(ProductWorkRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi sản phẩm.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa bản ghi sản phẩm."}


# --- Allowances CRUD ---
@router.get("/allowances", response_model=list[AllowanceOut])
def list_allowances(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(Allowance).where(Allowance.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(Allowance.year == year)
    if month is not None:
        stmt = stmt.where(Allowance.month == month)
    return db.scalars(stmt.order_by(Allowance.record_date.desc(), Allowance.id.desc())).all()


@router.post("/allowances", response_model=AllowanceOut, status_code=201)
def create_allowance(payload: AllowanceCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    y, m = payload.record_date.year, payload.record_date.month
    rec = Allowance(
        worker_id=worker.id,
        record_date=payload.record_date,
        year=y,
        month=m,
        name=payload.name.strip(),
        category=payload.category,
        amount=q2(payload.amount),
        affected_by_leave=payload.affected_by_leave,
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/allowances/{record_id}", response_model=AllowanceOut)
def update_allowance(record_id: int, payload: AllowanceUpdate, db: Session = Depends(get_db)):
    rec = db.get(Allowance, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản phụ cấp.")
    old_y, old_m = rec.year, rec.month
    if payload.record_date is not None:
        rec.record_date = payload.record_date
        rec.year = payload.record_date.year
        rec.month = payload.record_date.month
    if payload.name is not None:
        rec.name = payload.name.strip()
    if payload.category is not None:
        rec.category = payload.category
    if payload.amount is not None:
        rec.amount = q2(payload.amount)
    if payload.affected_by_leave is not None:
        rec.affected_by_leave = payload.affected_by_leave
    if payload.note is not None:
        rec.note = payload.note
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/allowances/{record_id}")
def delete_allowance(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(Allowance, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản phụ cấp.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa khoản phụ cấp."}


# --- Bonuses CRUD ---
@router.get("/bonuses", response_model=list[BonusOut])
def list_bonuses(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(Bonus).where(Bonus.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(Bonus.year == year)
    if month is not None:
        stmt = stmt.where(Bonus.month == month)
    return db.scalars(stmt.order_by(Bonus.record_date.desc(), Bonus.id.desc())).all()


@router.post("/bonuses", response_model=BonusOut, status_code=201)
def create_bonus(payload: BonusCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    y, m = payload.record_date.year, payload.record_date.month
    rec = Bonus(
        worker_id=worker.id,
        record_date=payload.record_date,
        year=y,
        month=m,
        name=payload.name.strip(),
        category=payload.category,
        amount=q2(payload.amount),
        affected_by_leave=payload.affected_by_leave,
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/bonuses/{record_id}", response_model=BonusOut)
def update_bonus(record_id: int, payload: BonusUpdate, db: Session = Depends(get_db)):
    rec = db.get(Bonus, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản thưởng.")
    old_y, old_m = rec.year, rec.month
    if payload.record_date is not None:
        rec.record_date = payload.record_date
        rec.year = payload.record_date.year
        rec.month = payload.record_date.month
    if payload.name is not None:
        rec.name = payload.name.strip()
    if payload.category is not None:
        rec.category = payload.category
    if payload.amount is not None:
        rec.amount = q2(payload.amount)
    if payload.affected_by_leave is not None:
        rec.affected_by_leave = payload.affected_by_leave
    if payload.note is not None:
        rec.note = payload.note
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/bonuses/{record_id}")
def delete_bonus(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(Bonus, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản thưởng.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa khoản thưởng."}


# --- Deductions CRUD ---
@router.get("/deductions", response_model=list[DeductionOut])
def list_deductions(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(Deduction).where(Deduction.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(Deduction.year == year)
    if month is not None:
        stmt = stmt.where(Deduction.month == month)
    return db.scalars(stmt.order_by(Deduction.record_date.desc(), Deduction.id.desc())).all()


@router.post("/deductions", response_model=DeductionOut, status_code=201)
def create_deduction(payload: DeductionCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    y, m = payload.record_date.year, payload.record_date.month
    rec = Deduction(
        worker_id=worker.id,
        record_date=payload.record_date,
        year=y,
        month=m,
        name=payload.name.strip(),
        category=payload.category,
        amount=q2(payload.amount),
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/deductions/{record_id}", response_model=DeductionOut)
def update_deduction(record_id: int, payload: DeductionUpdate, db: Session = Depends(get_db)):
    rec = db.get(Deduction, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản khấu trừ.")
    old_y, old_m = rec.year, rec.month
    if payload.record_date is not None:
        rec.record_date = payload.record_date
        rec.year = payload.record_date.year
        rec.month = payload.record_date.month
    if payload.name is not None:
        rec.name = payload.name.strip()
    if payload.category is not None:
        rec.category = payload.category
    if payload.amount is not None:
        rec.amount = q2(payload.amount)
    if payload.note is not None:
        rec.note = payload.note
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/deductions/{record_id}")
def delete_deduction(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(Deduction, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản khấu trừ.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa khoản khấu trừ."}


# --- Advances CRUD ---
@router.get("/advances", response_model=list[AdvanceOut])
def list_advances(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(Advance).where(Advance.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(Advance.year == year)
    if month is not None:
        stmt = stmt.where(Advance.month == month)
    return db.scalars(stmt.order_by(Advance.advance_date.desc(), Advance.id.desc())).all()


@router.post("/advances", response_model=AdvanceOut, status_code=201)
def create_advance(payload: AdvanceCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    y, m = payload.advance_date.year, payload.advance_date.month
    rec = Advance(
        worker_id=worker.id,
        advance_date=payload.advance_date,
        year=y,
        month=m,
        amount=q2(payload.amount),
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/advances/{record_id}", response_model=AdvanceOut)
def update_advance(record_id: int, payload: AdvanceUpdate, db: Session = Depends(get_db)):
    rec = db.get(Advance, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản ứng trước.")
    old_y, old_m = rec.year, rec.month
    if payload.advance_date is not None:
        rec.advance_date = payload.advance_date
        rec.year = payload.advance_date.year
        rec.month = payload.advance_date.month
    if payload.amount is not None:
        rec.amount = q2(payload.amount)
    if payload.note is not None:
        rec.note = payload.note
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/advances/{record_id}")
def delete_advance(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(Advance, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản ứng trước.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa khoản ứng trước."}


# --- Leave Records CRUD ---
@router.get("/leaves", response_model=list[LeaveRecordOut])
def list_leaves(
    worker_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(LeaveRecord).where(LeaveRecord.worker_id == worker.id)
    if year is not None:
        stmt = stmt.where(LeaveRecord.year == year)
    if month is not None:
        stmt = stmt.where(LeaveRecord.month == month)
    return db.scalars(stmt.order_by(LeaveRecord.leave_date.desc(), LeaveRecord.id.desc())).all()


@router.post("/leaves", response_model=LeaveRecordOut, status_code=201)
def create_leave(payload: LeaveRecordCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    ensure_default_leave_policies(db, worker.id)
    y, m = payload.leave_date.year, payload.leave_date.month

    policy = db.scalars(
        select(LeavePolicy).where(
            LeavePolicy.worker_id == worker.id,
            LeavePolicy.leave_type == payload.leave_type,
        )
    ).first()
    salary_impact = payload.salary_impact or (policy.salary_impact if policy else "deduct")
    allowance_impact = payload.allowance_impact or (policy.allowance_impact if policy else "keep")
    bonus_impact = payload.bonus_impact or (policy.bonus_impact if policy else "deduct")
    counts_as_absence = (
        payload.counts_as_absence
        if payload.counts_as_absence is not None
        else (policy.counts_as_absence_for_attendance if policy else True)
    )

    daily_rate = resolve_daily_rate_for_leave(db, worker, y, m)
    paid_leave_amount = q2(payload.leave_days * daily_rate) if salary_impact == "keep" else Decimal("0.00")

    rec = LeaveRecord(
        worker_id=worker.id,
        leave_date=payload.leave_date,
        year=y,
        month=m,
        leave_type=payload.leave_type,
        custom_leave_name=payload.custom_leave_name,
        leave_days=q2(payload.leave_days),
        daily_rate_snapshot=daily_rate,
        paid_leave_amount=paid_leave_amount,
        salary_impact=salary_impact,
        allowance_impact=allowance_impact,
        bonus_impact=bonus_impact,
        counts_as_absence=counts_as_absence,
        allowance_deduction_amount=q2(payload.allowance_deduction_amount),
        bonus_deduction_amount=q2(payload.bonus_deduction_amount),
        note=payload.note,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, worker.id, y, m)
    return rec


@router.put("/leaves/{record_id}", response_model=LeaveRecordOut)
def update_leave(record_id: int, payload: LeaveRecordUpdate, db: Session = Depends(get_db)):
    rec = db.get(LeaveRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi nghỉ làm.")
    old_y, old_m = rec.year, rec.month

    if payload.leave_date is not None:
        rec.leave_date = payload.leave_date
        rec.year = payload.leave_date.year
        rec.month = payload.leave_date.month
    if payload.leave_type is not None:
        rec.leave_type = payload.leave_type
    if payload.custom_leave_name is not None:
        rec.custom_leave_name = payload.custom_leave_name
    if payload.leave_days is not None:
        rec.leave_days = q2(payload.leave_days)
    if payload.salary_impact is not None:
        rec.salary_impact = payload.salary_impact
    if payload.allowance_impact is not None:
        rec.allowance_impact = payload.allowance_impact
    if payload.bonus_impact is not None:
        rec.bonus_impact = payload.bonus_impact
    if payload.counts_as_absence is not None:
        rec.counts_as_absence = payload.counts_as_absence
    if payload.allowance_deduction_amount is not None:
        rec.allowance_deduction_amount = q2(payload.allowance_deduction_amount)
    if payload.bonus_deduction_amount is not None:
        rec.bonus_deduction_amount = q2(payload.bonus_deduction_amount)
    if payload.note is not None:
        rec.note = payload.note

    rec.paid_leave_amount = (
        q2(Decimal(rec.leave_days) * Decimal(rec.daily_rate_snapshot))
        if rec.salary_impact == "keep"
        else Decimal("0.00")
    )

    db.commit()
    db.refresh(rec)
    recalculate_month_summary(db, rec.worker_id, old_y, old_m)
    if (rec.year, rec.month) != (old_y, old_m):
        recalculate_month_summary(db, rec.worker_id, rec.year, rec.month)
    return rec


@router.delete("/leaves/{record_id}")
def delete_leave(record_id: int, db: Session = Depends(get_db)):
    rec = db.get(LeaveRecord, record_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi nghỉ làm.")
    worker_id, y, m = rec.worker_id, rec.year, rec.month
    db.delete(rec)
    db.commit()
    recalculate_month_summary(db, worker_id, y, m)
    return {"message": "Đã xóa bản ghi nghỉ làm."}
