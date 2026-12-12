import os
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "postgresql://soghicong:soghicong123@localhost:5432/soghicong_test"

from app.core.database import Base, engine
from app.main import app


def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def test_per_month_standard_days_and_no_hardcoded_26_or_30():
    reset_db()
    with TestClient(app) as client:
        # Onboard as Công nhân for 2026-01 with 24 standard days
        res = client.post(
            "/api/workers/onboarding",
            json={
                "name": "Cô Lan",
                "worker_type": "cong_nhan",
                "active_work_mode": "daily",
                "year": 2026,
                "month": 1,
                "monthly_base_salary": 6000000,
                "standard_work_days": 24,
            },
        )
        assert res.status_code == 200

        # Log 1 day in Jan 2026 -> 6,000,000 / 24 = 250,000
        a1 = client.post(
            "/api/attendance",
            json={"work_date": "2026-01-10", "work_units": 1, "note": "Tháng 1"},
        )
        assert a1.status_code == 201
        assert float(a1.json()["daily_rate_snapshot"]) == 250000.0
        assert float(a1.json()["base_amount"]) == 250000.0

        # Trying to log in Feb 2026 WITHOUT setting Feb standard_work_days MUST fail (never default to 26 or 30!)
        fail_feb = client.post(
            "/api/attendance",
            json={"work_date": "2026-02-05", "work_units": 1},
        )
        assert fail_feb.status_code == 400

        # Configure Feb 2026 with 20 standard days -> 6,000,000 / 20 = 300,000
        s2 = client.put(
            "/api/salary-settings",
            json={
                "year": 2026,
                "month": 2,
                "monthly_base_salary": 6000000,
                "standard_work_days": 20,
            },
        )
        assert s2.status_code == 200
        assert float(s2.json()["computed_daily_rate"]) == 300000.0

        a2 = client.post(
            "/api/attendance",
            json={"work_date": "2026-02-05", "work_units": 0.5, "note": "Tháng 2 nửa ngày"},
        )
        assert a2.status_code == 201
        assert float(a2.json()["daily_rate_snapshot"]) == 300000.0
        assert float(a2.json()["base_amount"]) == 150000.0

        # Verify Jan was NOT altered when Feb was added
        jan_stats = client.get("/api/stats/monthly?year=2026&month=1").json()["summary"]
        assert float(jan_stats["daily_income"]) == 250000.0


def test_product_snapshot_immutability_and_multi_product_day():
    reset_db()
    with TestClient(app) as client:
        client.post(
            "/api/workers/onboarding",
            json={
                "name": "Chú Minh",
                "worker_type": "cong_nhan",
                "active_work_mode": "product",
                "year": 2026,
                "month": 5,
            },
        )

        p1 = client.post(
            "/api/products",
            json={"name": "May cổ áo", "code": "CA01", "unit_price": 10000, "unit": "cái"},
        ).json()
        p2 = client.post(
            "/api/products",
            json={"name": "Tra tay áo", "unit_price": 15000, "unit": "cái"},
        ).json()

        # Log 2 products on the same day 2026-05-10
        batch = client.post(
            "/api/records/daily-batch",
            json={
                "entry_date": "2026-05-10",
                "work_mode": "product",
                "products": [
                    {"product_id": p1["id"], "quantity": 50, "note": "Ca sáng"},
                    {"product_id": p2["id"], "quantity": 20, "note": "Ca chiều"},
                ],
            },
        )
        assert batch.status_code == 200
        # 50*10,000 + 20*15,000 = 800,000
        assert float(batch.json()["summary"]["product_income"]) == 800000.0

        # Change product 1 price to 18,000 -> old record MUST keep 10,000
        upd_p = client.put(f"/api/products/{p1['id']}", json={"unit_price": 18000})
        assert upd_p.status_code == 200

        # Log product 1 again on 2026-05-11 -> uses new price 18,000
        pw_new = client.post(
            "/api/product-work",
            json={"product_id": p1["id"], "work_date": "2026-05-11", "quantity": 10},
        )
        assert pw_new.status_code == 201
        assert float(pw_new.json()["unit_price_snapshot"]) == 18000.0
        assert float(pw_new.json()["total_amount"]) == 180000.0

        # Edit quantity of old 2026-05-10 record for p1 from 50 to 60 -> MUST still use 10,000!
        records = client.get("/api/product-work?year=2026&month=5").json()
        old_p1_rec = [r for r in records if r["work_date"] == "2026-05-10" and r["product_id"] == p1["id"]][0]
        edited = client.put(f"/api/product-work/{old_p1_rec['id']}", json={"quantity": 60})
        assert edited.status_code == 200
        assert float(edited.json()["unit_price_snapshot"]) == 10000.0
        assert float(edited.json()["total_amount"]) == 600000.0

        # Total May product income: 600,000 + 300,000 + 180,000 = 1,080,000
        stats = client.get("/api/stats/monthly?year=2026&month=5").json()["summary"]
        assert float(stats["product_income"]) == 1080000.0
        assert float(stats["total_product_quantity"]) == 90.0


def test_worker_type_switch_preserves_history_and_combined_formula():
    reset_db()
    with TestClient(app) as client:
        # 1. Start as Công nhân in March 2026
        client.post(
            "/api/workers/onboarding",
            json={
                "name": "Anh Tuấn",
                "worker_type": "cong_nhan",
                "active_work_mode": "combined",
                "year": 2026,
                "month": 3,
                "monthly_base_salary": 7800000,
                "standard_work_days": 26,
                "seniority_fixed_allowance": 300000,
                "seniority_years": 3,
                "seniority_per_year_amount": 100000,
                "attendance_bonus_amount": 500000,
                "attendance_rule_type": "no_leave",
            },
        )
        p = client.post(
            "/api/products",
            json={"name": "Đóng gói", "unit_price": 5000, "unit": "thùng"},
        ).json()

        # Combined day: 1 công (300,000) + 10 thùng (50,000) + phụ cấp ăn (50,000) + thưởng (100,000) + ứng (200,000) + trừ (30,000)
        res = client.post(
            "/api/records/daily-batch",
            json={
                "entry_date": "2026-03-10",
                "work_mode": "combined",
                "work_units": 1,
                "products": [{"product_id": p["id"], "quantity": 10}],
                "allowances": [{"name": "Ăn trưa", "amount": 50000, "affected_by_leave": False}],
                "bonuses": [{"name": "Năng suất", "amount": 100000}],
                "deductions": [{"name": "Đồng phục", "amount": 30000}],
                "advance_amount": 200000,
            },
        )
        assert res.status_code == 200
        s_mar = res.json()["summary"]
        # Daily: 300,000
        # Product: 50,000
        # Allowances: seniority (300,000 + 3*100,000 = 600,000) + other (50,000) = 650,000
        # Bonuses: attendance_bonus (500,000, qualified=True because no leave) + other (100,000) = 600,000
        # Gross: 300,000 + 50,000 + 650,000 + 600,000 = 1,600,000
        # Net: 1,600,000 - 200,000 - 30,000 = 1,370,000
        assert float(s_mar["daily_income"]) == 300000.0
        assert float(s_mar["product_income"]) == 50000.0
        assert float(s_mar["seniority_allowance_total"]) == 600000.0
        assert float(s_mar["total_allowances"]) == 650000.0
        assert s_mar["attendance_bonus_qualified"] is True
        assert float(s_mar["total_bonuses"]) == 600000.0
        assert float(s_mar["gross_income"]) == 1600000.0
        assert float(s_mar["net_income"]) == 1370000.0

        # 2. Switch to Thợ xây in Settings -> March history MUST remain untouched!
        sw = client.patch(
            "/api/workers/current",
            json={"worker_type": "tho_xay", "active_work_mode": "daily"},
        )
        assert sw.status_code == 200
        assert sw.json()["worker_type"] == "tho_xay"

        mar_after_switch = client.get("/api/stats/monthly?year=2026&month=3").json()["summary"]
        assert float(mar_after_switch["net_income"]) == 1370000.0

        # 3. Configure April 2026 as Thợ xây (480,000/day) and log custom units 0.75 + 1.5
        client.put(
            "/api/salary-settings",
            json={
                "year": 2026,
                "month": 4,
                "worker_type_snapshot": "tho_xay",
                "daily_wage": 480000,
            },
        )
        r1 = client.post(
            "/api/attendance",
            json={"work_date": "2026-04-02", "work_units": 0.75, "is_custom_units": True, "note": "Làm tới 3h chiều"},
        )
        assert r1.status_code == 201
        assert float(r1.json()["base_amount"]) == 360000.0

        r2 = client.post(
            "/api/attendance",
            json={"work_date": "2026-04-03", "work_units": 1.5, "is_custom_units": True, "note": "Tăng ca tối"},
        )
        assert r2.status_code == 201
        assert float(r2.json()["base_amount"]) == 720000.0

        # 4. Check Yearly summary (March + April)
        yearly = client.get("/api/stats/yearly?year=2026").json()
        # March net = 1,370,000; April net = 1,080,000 => Year net = 2,450,000
        assert float(yearly["net_income"]) == 2450000.0
        assert yearly["highest_month"]["month"] == 3
        assert yearly["lowest_month"]["month"] == 4


def test_leave_impacts_and_backup_restore_roundtrip():
    reset_db()
    with TestClient(app) as client:
        client.post(
            "/api/workers/onboarding",
            json={
                "name": "Chị Hoa",
                "worker_type": "cong_nhan",
                "active_work_mode": "daily",
                "year": 2026,
                "month": 6,
                "monthly_base_salary": 6000000,
                "standard_work_days": 20,  # 300,000 / day
                "attendance_bonus_amount": 400000,
                "attendance_rule_type": "no_leave",
            },
        )

        # Log 1 worked day (300,000) + 1 paid leave day (Nghỉ phép: keep salary, keep bonus)
        client.post(
            "/api/attendance",
            json={"work_date": "2026-06-01", "work_units": 1},
        )
        client.post(
            "/api/leaves",
            json={"leave_date": "2026-06-02", "leave_type": "nghi_phep", "leave_days": 1},
        )
        s1 = client.get("/api/stats/monthly?year=2026&month=6").json()["summary"]
        # 300k worked + 300k paid leave + 400k attendance bonus (Nghỉ phép keeps bonus & counts_as_absence=False)
        assert float(s1["daily_income"]) == 300000.0
        assert float(s1["paid_leave_income"]) == 300000.0
        assert s1["attendance_bonus_qualified"] is True
        assert float(s1["gross_income"]) == 1000000.0

        # Add an allowance affected by leave (200,000) and take 1 day unpaid leave (Nghỉ không phép -> deducts allowance pro-rata 200k/20 = 10k and forfeits attendance bonus!)
        client.post(
            "/api/allowances",
            json={"record_date": "2026-06-01", "name": "Chuyên hỗ trợ", "amount": 200000, "affected_by_leave": True},
        )
        lv_unpaid = client.post(
            "/api/leaves",
            json={"leave_date": "2026-06-03", "leave_type": "nghi_khong_phep", "leave_days": 1},
        ).json()

        s2 = client.get("/api/stats/monthly?year=2026&month=6").json()["summary"]
        assert s2["attendance_bonus_qualified"] is False
        assert float(s2["attendance_bonus_earned"]) == 0.0
        assert float(s2["leave_allowance_deduction"]) == 10000.0
        assert float(s2["total_allowances"]) == 190000.0

        # Delete the unpaid leave -> attendance bonus & full allowance restore automatically!
        client.delete(f"/api/leaves/{lv_unpaid['id']}")
        s3 = client.get("/api/stats/monthly?year=2026&month=6").json()["summary"]
        assert s3["attendance_bonus_qualified"] is True
        assert float(s3["total_allowances"]) == 200000.0
        assert float(s3["gross_income"]) == 1200000.0

        # Export backup, wipe DB, restore, and verify data + ability to insert new record
        backup = client.get("/api/backup/export").json()
        reset_db()
        res_restore = client.post("/api/backup/restore", json=backup)
        assert res_restore.status_code == 200

        s_restored = client.get("/api/stats/monthly?year=2026&month=6").json()["summary"]
        assert float(s_restored["gross_income"]) == 1200000.0

        # Verify Postgres sequence sync works cleanly for new inserts after restore
        after_restore_att = client.post(
            "/api/attendance",
            json={"work_date": "2026-06-04", "work_units": 1},
        )
        assert after_restore_att.status_code == 201


def test_attendance_bonus_rules_and_cross_month_move_recalc():
    reset_db()
    with TestClient(app) as client:
        # Onboard as Công nhân for July 2026 with full_standard_days rule (standard=2 days for quick test)
        client.post(
            "/api/workers/onboarding",
            json={
                "name": "Bác Bình",
                "worker_type": "cong_nhan",
                "active_work_mode": "daily",
                "year": 2026,
                "month": 7,
                "monthly_base_salary": 2000000,
                "standard_work_days": 2,
                "attendance_bonus_amount": 300000,
                "attendance_rule_type": "full_standard_days",
            },
        )
        # Configure Aug 2026 as well
        client.put(
            "/api/salary-settings",
            json={
                "year": 2026,
                "month": 8,
                "monthly_base_salary": 2000000,
                "standard_work_days": 2,
                "attendance_bonus_amount": 300000,
                "attendance_rule_type": "max_leave_days",
                "attendance_max_leave_days": 1,
            },
        )

        # Log 1 day in July -> only 1/2 standard days => NOT qualified yet
        r1 = client.post("/api/attendance", json={"work_date": "2026-07-01", "work_units": 1}).json()
        s_jul_1 = client.get("/api/stats/monthly?year=2026&month=7").json()["summary"]
        assert s_jul_1["attendance_bonus_qualified"] is False
        assert float(s_jul_1["attendance_bonus_earned"]) == 0.0

        # Log 2nd day in July -> 2/2 standard days => QUALIFIED!
        r2 = client.post("/api/attendance", json={"work_date": "2026-07-02", "work_units": 1, "note": "Làm đủ"}).json()
        s_jul_2 = client.get("/api/stats/monthly?year=2026&month=7").json()["summary"]
        assert s_jul_2["attendance_bonus_qualified"] is True
        assert float(s_jul_2["attendance_bonus_earned"]) == 300000.0
        assert float(s_jul_2["net_income"]) == 2300000.0

        # Move r2 from July to August -> July drops to 1/2 (loses bonus), August gains 1 day + bonus!
        upd = client.put(f"/api/attendance/{r2['id']}", json={"work_date": "2026-08-05"})
        assert upd.status_code == 200

        s_jul_after = client.get("/api/stats/monthly?year=2026&month=7").json()["summary"]
        s_aug_after = client.get("/api/stats/monthly?year=2026&month=8").json()["summary"]
        assert s_jul_after["attendance_bonus_qualified"] is False
        assert float(s_jul_after["net_income"]) == 1000000.0
        assert s_aug_after["attendance_bonus_qualified"] is True
        assert float(s_aug_after["net_income"]) == 1300000.0

        # Verify History search filter finds r2 by note
        hist = client.get("/api/history?search=Làm%20đủ").json()
        assert len(hist) == 1
        assert hist[0]["id"] == r2["id"]


def test_auto_standard_days_and_sunday_x2():
    reset_db()
    with TestClient(app) as client:
        # 1. Check Vietnam calendar calculation for Jan 2026 (31 days - 4 Sundays - 1 Tết Dương lịch = 26)
        cal_jan = client.get("/api/calendar-info/2026/1").json()
        assert cal_jan["days_in_month"] == 31
        assert cal_jan["sunday_count"] == 4
        assert cal_jan["non_sunday_holiday_count"] == 1
        assert cal_jan["recommended_standard_work_days"] == 26

        # 2. Check Feb 2026 (28 days - 4 Sundays - 5 Tết Nguyên Đán = 19)
        cal_feb = client.get("/api/calendar-info/2026/2").json()
        assert cal_feb["days_in_month"] == 28
        assert cal_feb["sunday_count"] == 4
        assert cal_feb["non_sunday_holiday_count"] == 5
        assert cal_feb["recommended_standard_work_days"] == 19

        # 3. Check Dec 2026 (31 days - 4 Sundays - 0 holidays = 27)
        cal_dec = client.get("/api/calendar-info/2026/12").json()
        assert cal_dec["recommended_standard_work_days"] == 27

        # 4. Onboard with auto_standard_days=True for Dec 2026 (8,100,000 / 27 = 300,000/day)
        ob = client.post(
            "/api/workers/onboarding",
            json={
                "name": "Chú Hùng",
                "worker_type": "cong_nhan",
                "active_work_mode": "daily",
                "year": 2026,
                "month": 12,
                "monthly_base_salary": 8100000,
                "auto_standard_days": True,
                "sunday_multiplier": 2,
            },
        )
        assert ob.status_code == 200
        dec_setting = client.get("/api/salary-settings/2026/12").json()
        assert float(dec_setting["standard_work_days"]) == 27.0
        assert float(dec_setting["computed_daily_rate"]) == 300000.0

        # 5. Record Saturday 2026-12-12 (1 công -> x1 = 300,000) and Sunday 2026-12-13 (1 công -> x2 = 600,000)
        sat = client.post(
            "/api/attendance",
            json={"work_date": "2026-12-12", "work_units": 1, "note": "Thứ 7"},
        )
        assert sat.status_code == 201
        assert sat.json()["is_sunday"] is False
        assert float(sat.json()["multiplier"]) == 1.0
        assert float(sat.json()["base_amount"]) == 300000.0

        sun = client.post(
            "/api/attendance",
            json={"work_date": "2026-12-13", "work_units": 1, "note": "Làm Chủ nhật"},
        )
        assert sun.status_code == 201
        assert sun.json()["is_sunday"] is True
        assert float(sun.json()["multiplier"]) == 2.0
        assert float(sun.json()["base_amount"]) == 600000.0

        summary = client.get("/api/stats/monthly?year=2026&month=12").json()["summary"]
        assert float(summary["total_work_days"]) == 2.0
        assert float(summary["sunday_work_days"]) == 1.0
        assert float(summary["daily_income"]) == 900000.0
        assert float(summary["sunday_income"]) == 600000.0

        # 6. Move Saturday record onto Sunday 2026-12-20 -> auto upgrades multiplier to 2.0!
        moved = client.put(f"/api/attendance/{sat.json()['id']}", json={"work_date": "2026-12-20"})
        assert moved.status_code == 200
        assert moved.json()["is_sunday"] is True
        assert float(moved.json()["multiplier"]) == 2.0
        assert float(moved.json()["base_amount"]) == 600000.0

        summary_after = client.get("/api/stats/monthly?year=2026&month=12").json()["summary"]
        assert float(summary_after["sunday_work_days"]) == 2.0
        assert float(summary_after["daily_income"]) == 1200000.0
        assert float(summary_after["sunday_income"]) == 1200000.0

        # 7. Backup & restore keeps Sunday x2 and auto_standard_days intact
        bkp = client.get("/api/backup/export").json()
        reset_db()
        assert client.post("/api/backup/restore", json=bkp).status_code == 200
        restored = client.get("/api/stats/monthly?year=2026&month=12").json()["summary"]
        assert float(restored["sunday_income"]) == 1200000.0


