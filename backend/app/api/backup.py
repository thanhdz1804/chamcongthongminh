import json
from datetime import date
from typing import Any
from fastapi import APIRouter, Body, Depends, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.backup import export_full_backup, restore_full_backup

router = APIRouter(prefix="/api/backup", tags=["Sao lưu & Khôi phục"])


@router.get("/export")
def download_backup(db: Session = Depends(get_db)):
    payload = export_full_backup(db)
    filename = f"so-ghi-cong-backup-{date.today().isoformat()}.json"
    return Response(
        content=json.dumps(payload, ensure_ascii=False, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/restore")
def upload_restore(payload: dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    counts = restore_full_backup(db, payload)
    return {
        "message": "Đã khôi phục toàn bộ dữ liệu thành công.",
        "restored": counts,
    }
