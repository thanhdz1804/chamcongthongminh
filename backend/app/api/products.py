from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_active_worker
from app.core.database import get_db
from app.models.models import Product
from app.schemas.schemas import ProductCreate, ProductOut, ProductUpdate
from app.services.calculation import q2

router = APIRouter(prefix="/api/products", tags=["Quản lý sản phẩm & Đơn giá"])


@router.get("", response_model=list[ProductOut])
def list_products(
    worker_id: int | None = None,
    active_only: bool = False,
    search: str | None = None,
    db: Session = Depends(get_db),
):
    worker = get_active_worker(db, worker_id)
    stmt = select(Product).where(Product.worker_id == worker.id)
    if active_only:
        stmt = stmt.where(Product.is_active.is_(True))
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where((Product.name.ilike(term)) | (Product.code.ilike(term)))
    stmt = stmt.order_by(Product.is_active.desc(), Product.id.desc())
    return db.scalars(stmt).all()


@router.post("", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    worker = get_active_worker(db, payload.worker_id)
    product = Product(
        worker_id=worker.id,
        name=payload.name.strip(),
        code=payload.code.strip() if payload.code else None,
        unit_price=q2(payload.unit_price),
        unit=payload.unit.strip(),
        note=payload.note,
        is_active=payload.is_active,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


@router.put("/{product_id}", response_model=ProductOut)
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm.")

    # Chỉ cập nhật thông tin bảng products; tuyệt đối KHÔNG sửa unit_price_snapshot của product_work_records cũ
    if payload.name is not None:
        product.name = payload.name.strip()
    if payload.code is not None:
        product.code = payload.code.strip() or None
    if payload.unit_price is not None:
        product.unit_price = q2(payload.unit_price)
    if payload.unit is not None:
        product.unit = payload.unit.strip()
    if payload.note is not None:
        product.note = payload.note
    if payload.is_active is not None:
        product.is_active = payload.is_active

    db.commit()
    db.refresh(product)
    return product


@router.delete("/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm.")
    # product_work_records dùng ON DELETE SET NULL và đã lưu snapshot nên lịch sử vẫn nguyên vẹn
    db.delete(product)
    db.commit()
    return {"message": "Đã xóa sản phẩm khỏi danh mục. Các bản ghi công sản phẩm cũ vẫn được giữ nguyên lịch sử."}
