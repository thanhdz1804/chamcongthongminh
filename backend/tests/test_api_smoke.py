import os
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "postgresql://soghicong:soghicong123@localhost:5432/soghicong_test"

from app.core.database import Base, engine
from app.main import app


def test_health_and_initial_seed():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"

        modes = client.get("/api/work-modes")
        assert modes.status_code == 200
        codes = {m["code"] for m in modes.json()}
        assert codes == {"daily", "product", "combined"}

        worker = client.get("/api/workers/current")
        assert worker.status_code == 200
        assert worker.json()["onboarding_completed"] is False

        policies = client.get("/api/leave-policies")
        assert policies.status_code == 200
        assert len(policies.json()) >= 5
