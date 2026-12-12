import calendar
import json
import math
from datetime import date, timedelta

PI = math.pi


def _jd_from_date(dd: int, mm: int, yy: int) -> int:
    a = (14 - mm) // 12
    y = yy + 4800 - a
    m = mm + 12 * a - 3
    return dd + (153 * m + 2) // 5 + 365 * y + y // 4 - y // 100 + y // 400 - 32045


def _jd_to_date(jd: int) -> date:
    a = jd + 32044
    b = (4 * a + 3) // 146097
    c = a - (b * 146097) // 4
    d = (4 * c + 3) // 1461
    e = c - (1461 * d) // 4
    m = (5 * e + 2) // 153
    day = e - (153 * m + 2) // 5 + 1
    month = m + 3 - 12 * (m // 10)
    year = b * 100 + d - 4800 + m // 10
    return date(year, month, day)


def _new_moon(k: float) -> float:
    t = k / 1236.85
    t2 = t * t
    t3 = t2 * t
    dr = PI / 180
    jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
    jd1 += 0.00033 * math.sin((166.56 + 132.87 * t - 0.009173 * t2) * dr)
    m = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3
    mpr = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3
    f = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3
    c1 = (0.1734 - 0.000393 * t) * math.sin(m * dr) + 0.0021 * math.sin(2 * dr * m)
    c1 -= 0.4068 * math.sin(mpr * dr) + 0.0161 * math.sin(dr * 2 * mpr)
    c1 -= 0.0004 * math.sin(dr * 3 * mpr)
    c1 += 0.0104 * math.sin(dr * 2 * f) - 0.0051 * math.sin(dr * (m + mpr))
    c1 -= 0.0074 * math.sin(dr * (m - mpr)) + 0.0004 * math.sin(dr * (2 * f + m))
    c1 -= 0.0004 * math.sin(dr * (2 * f - m)) - 0.0006 * math.sin(dr * (2 * f + mpr))
    c1 += 0.0010 * math.sin(dr * (2 * f - mpr)) + 0.0005 * math.sin(dr * (2 * mpr + m))
    if t < -11:
        deltat = 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3
    else:
        deltat = -0.000278 + 0.000265 * t + 0.000262 * t2
    return jd1 + c1 - deltat


def _sun_longitude(jdn: float) -> float:
    t = (jdn - 2451545.0) / 36525
    t2 = t * t
    dr = PI / 180
    m = 357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t * t2
    l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2
    dl = (1.914600 - 0.004817 * t - 0.000014 * t2) * math.sin(dr * m)
    dl += (0.019993 - 0.000101 * t) * math.sin(dr * 2 * m) + 0.000290 * math.sin(dr * 3 * m)
    l_rad = (l0 + dl) * dr
    l_rad -= PI * 2 * int(l_rad / (PI * 2))
    return l_rad


def _get_sun_longitude(day_number: int, tz: int = 7) -> int:
    return int(_sun_longitude(day_number - 0.5 - tz / 24.0) / PI * 6)


def _get_new_moon_day(k: int, tz: int = 7) -> int:
    return int(_new_moon(k) + 0.5 + tz / 24.0)


def _get_lunar_month11(yy: int, tz: int = 7) -> int:
    off = _jd_from_date(31, 12, yy) - 2415021
    k = int(off / 29.530588853)
    nm = _get_new_moon_day(k, tz)
    if _get_sun_longitude(nm, tz) >= 9:
        nm = _get_new_moon_day(k - 1, tz)
    return nm


def _get_leap_month_offset(a11: int, tz: int = 7) -> int:
    k = int((a11 - 2415021.076998695) / 29.530588853 + 0.5)
    i = 1
    arc = _get_sun_longitude(_get_new_moon_day(k + i, tz), tz)
    while True:
        last = arc
        i += 1
        arc = _get_sun_longitude(_get_new_moon_day(k + i, tz), tz)
        if not (arc != last and i < 14):
            break
    return i - 1


def lunar_to_solar(lunar_day: int, lunar_month: int, lunar_year: int, lunar_leap: int = 0, tz: int = 7) -> date:
    if lunar_month < 11:
        a11 = _get_lunar_month11(lunar_year - 1, tz)
        b11 = _get_lunar_month11(lunar_year, tz)
    else:
        a11 = _get_lunar_month11(lunar_year, tz)
        b11 = _get_lunar_month11(lunar_year + 1, tz)
    k = int(0.5 + (a11 - 2415021.076998695) / 29.530588853)
    off = lunar_month - 11
    if off < 0:
        off += 12
    if b11 - a11 > 365:
        leap_off = _get_leap_month_offset(a11, tz)
        leap_month = leap_off - 2
        if leap_month < 0:
            leap_month += 12
        if lunar_leap != 0 and lunar_month != leap_month:
            raise ValueError("Invalid lunar leap month")
        elif lunar_leap != 0 or off >= leap_off:
            off += 1
    month_start = _get_new_moon_day(k + off, tz)
    return _jd_to_date(month_start + lunar_day - 1)


def get_vietnam_official_holidays_for_year(year: int) -> dict[date, str]:
    holidays: dict[date, str] = {}

    # 1. Tết Dương lịch
    holidays[date(year, 1, 1)] = "Tết Dương lịch"

    # 2. Tết Nguyên Đán (5 ngày: 29/30 tháng Chạp + mùng 1, 2, 3, 4 tháng Giêng)
    # Kiểm tra cả Tết của năm hiện tại và năm kế tiếp (phòng khi mùng 1 rơi đầu tháng 1 dương hoặc cuối tháng 1)
    for lunar_yr in (year, year + 1):
        tet_m1 = lunar_to_solar(1, 1, lunar_yr)
        tet_days = [
            (tet_m1 - timedelta(days=1), "Tết Nguyên Đán (Tất niên)"),
            (tet_m1, "Mùng 1 Tết Nguyên Đán"),
            (tet_m1 + timedelta(days=1), "Mùng 2 Tết Nguyên Đán"),
            (tet_m1 + timedelta(days=2), "Mùng 3 Tết Nguyên Đán"),
            (tet_m1 + timedelta(days=3), "Mùng 4 Tết Nguyên Đán"),
        ]
        for d, label in tet_days:
            if d.year == year:
                holidays[d] = label

    # 3. Giỗ Tổ Hùng Vương (10/3 Âm lịch)
    hung_vuong = lunar_to_solar(10, 3, year)
    if hung_vuong.year == year:
        holidays[hung_vuong] = "Giỗ Tổ Hùng Vương (10/3 ÂL)"

    # 4. Giải phóng miền Nam & Quốc tế Lao động
    holidays[date(year, 4, 30)] = "Ngày Giải phóng miền Nam (30/4)"
    holidays[date(year, 5, 1)] = "Ngày Quốc tế Lao động (1/5)"

    # 5. Quốc khánh (02/09 + 1 ngày liền kề 01/09)
    holidays[date(year, 9, 1)] = "Nghỉ lễ Quốc khánh (1/9)"
    holidays[date(year, 9, 2)] = "Ngày Quốc khánh (2/9)"

    return holidays


def get_month_calendar_info(
    year: int,
    month: int,
    custom_holidays_json: str | None = None,
) -> dict:
    days_in_month = calendar.monthrange(year, month)[1]
    all_dates = [date(year, month, d) for d in range(1, days_in_month + 1)]
    sundays = [d for d in all_dates if d.weekday() == 6]
    sunday_set = set(sundays)

    official_year_holidays = get_vietnam_official_holidays_for_year(year)
    holiday_map: dict[date, str] = {
        d: name for d, name in official_year_holidays.items() if d.month == month
    }

    # Hỗ trợ danh sách ngày lễ tùy chỉnh cho tháng (JSON object {"add": ["YYYY-MM-DD"], "remove": ["YYYY-MM-DD"]} hoặc list)
    if custom_holidays_json:
        try:
            parsed = json.loads(custom_holidays_json)
            if isinstance(parsed, list):
                # Override toàn bộ danh sách ngày lễ của tháng
                holiday_map = {}
                for iso in parsed:
                    d = date.fromisoformat(iso[:10])
                    if d.year == year and d.month == month:
                        holiday_map[d] = official_year_holidays.get(d, "Ngày lễ tùy chỉnh")
            elif isinstance(parsed, dict):
                for iso in parsed.get("remove", []):
                    d = date.fromisoformat(iso[:10])
                    holiday_map.pop(d, None)
                for item in parsed.get("add", []):
                    if isinstance(item, str):
                        d = date.fromisoformat(item[:10])
                        label = "Ngày lễ / Nghỉ bù"
                    else:
                        d = date.fromisoformat(item["date"][:10])
                        label = item.get("name") or "Ngày lễ / Nghỉ bù"
                    if d.year == year and d.month == month:
                        holiday_map[d] = label
        except (ValueError, TypeError, KeyError):
            pass

    holidays_out = []
    non_sunday_holiday_dates: set[date] = set()
    for d in sorted(holiday_map.keys()):
        is_sun = d in sunday_set
        if not is_sun:
            non_sunday_holiday_dates.add(d)
        holidays_out.append(
            {
                "date": d.isoformat(),
                "name": holiday_map[d],
                "is_sunday": is_sun,
            }
        )

    non_working_days = sunday_set | non_sunday_holiday_dates
    recommended_standard_work_days = max(1, days_in_month - len(non_working_days))

    return {
        "year": year,
        "month": month,
        "days_in_month": days_in_month,
        "sundays": [d.isoformat() for d in sundays],
        "sunday_count": len(sundays),
        "holidays": holidays_out,
        "non_sunday_holiday_count": len(non_sunday_holiday_dates),
        "recommended_standard_work_days": recommended_standard_work_days,
    }
