from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import Worker
from app.services.seed import ensure_default_worker


def get_active_worker(db: Session, worker_id: int | None = None) -> Worker:
    if worker_id is not None:
        worker = db.get(Worker, worker_id)
        if worker is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ người lao động.")
        return worker
    worker = db.scalars(select(Worker).order_by(Worker.id.asc())).first()
    if worker is None:
        return ensure_default_worker(db)
    return worker
