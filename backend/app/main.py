from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import backup, products, records, salary_settings, stats, workers
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.services.seed import ensure_default_worker

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Đảm bảo bảng và dữ liệu nền tối thiểu tồn tại khi khởi chạy (Alembic cũng quản lý schema riêng)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_default_worker(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="API cho ứng dụng Sổ Ghi Công — ghi chép ngày công, sản phẩm và tính tiền công cá nhân & gia đình.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(workers.router)
app.include_router(salary_settings.router)
app.include_router(products.router)
app.include_router(records.router)
app.include_router(stats.router)
app.include_router(backup.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": "Sổ Ghi Công"}


# Hỗ trợ phục vụ frontend đã build khi chạy online (Docker / Render / Railway)
_backend_static = Path(__file__).resolve().parents[1] / "static_dist"
_repo_frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
static_dir = _backend_static if _backend_static.exists() else _repo_frontend_dist

if (settings.serve_static or static_dir.exists()) and static_dir.exists():
    assets_dir = static_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/")
    def serve_root():
        index_file = static_dir / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        raise HTTPException(status_code=404, detail="Chưa có giao diện build.")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Không tìm thấy API endpoint.")
        candidate = (static_dir / full_path).resolve()
        if full_path and candidate.is_file() and static_dir.resolve() in candidate.parents:
            return FileResponse(str(candidate))
        index_file = static_dir / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        raise HTTPException(status_code=404, detail="Chưa có giao diện build.")
