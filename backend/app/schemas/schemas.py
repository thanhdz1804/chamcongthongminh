from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


WorkerType = Literal["cong_nhan", "tho_xay"]
WorkModeType = Literal["daily", "product", "combined"]
AttendanceRuleType = Literal["none", "no_leave", "max_leave_days", "full_standard_days", "custom"]
ImpactType = Literal["keep", "deduct"]


class ORMBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Worker & Onboarding ---
class WorkerBase(BaseModel):
    name: str = Field(default="Sổ của tôi", min_length=1, max_length=120)
    worker_type: WorkerType = "cong_nhan"
    active_work_mode: WorkModeType = "daily"


class WorkerCreate(WorkerBase):
    pass


class WorkerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    worker_type: WorkerType | None = None
    active_work_mode: WorkModeType | None = None
    onboarding_completed: bool | None = None


class WorkerOut(ORMBase):
    id: int
    name: str
    worker_type: str
    active_work_mode: str
    onboarding_completed: bool
    created_at: datetime
    updated_at: datetime | None = None


class CalendarHolidayItem(BaseModel):
    date: str
    name: str
    is_sunday: bool


class MonthCalendarInfoOut(BaseModel):
    year: int
    month: int
    days_in_month: int
    sundays: list[str]
    sunday_count: int
    holidays: list[CalendarHolidayItem]
    non_sunday_holiday_count: int
    recommended_standard_work_days: int


class OnboardingCompleteRequest(BaseModel):
    name: str = Field(default="Sổ của tôi", min_length=1, max_length=120)
    worker_type: WorkerType
    active_work_mode: WorkModeType = "daily"
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    monthly_base_salary: Decimal = Field(default=Decimal("0"), ge=0)
    standard_work_days: Decimal | None = Field(default=None, gt=0, le=31)
    auto_standard_days: bool | None = None
    sunday_multiplier: Decimal = Field(default=Decimal("2.00"), ge=1, le=5)
    holiday_dates_json: str | None = None
    daily_wage: Decimal = Field(default=Decimal("0"), ge=0)
    seniority_fixed_allowance: Decimal = Field(default=Decimal("0"), ge=0)
    seniority_years: Decimal = Field(default=Decimal("0"), ge=0)
    seniority_per_year_amount: Decimal = Field(default=Decimal("0"), ge=0)
    attendance_bonus_amount: Decimal = Field(default=Decimal("0"), ge=0)
    attendance_rule_type: AttendanceRuleType = "no_leave"


class WorkModeOut(ORMBase):
    code: str
    name: str
    description: str | None = None
    is_active: bool


# --- Salary Settings ---
class SalarySettingUpsert(BaseModel):
    worker_id: int | None = None
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    worker_type_snapshot: WorkerType | None = None
    monthly_base_salary: Decimal = Field(default=Decimal("0"), ge=0)
    standard_work_days: Decimal | None = Field(default=None, gt=0, le=31)
    auto_standard_days: bool | None = None
    sunday_multiplier: Decimal = Field(default=Decimal("2.00"), ge=1, le=5)
    holiday_dates_json: str | None = None
    daily_wage: Decimal = Field(default=Decimal("0"), ge=0)
    seniority_fixed_allowance: Decimal = Field(default=Decimal("0"), ge=0)
    seniority_years: Decimal = Field(default=Decimal("0"), ge=0)
    seniority_per_year_amount: Decimal = Field(default=Decimal("0"), ge=0)
    attendance_bonus_amount: Decimal = Field(default=Decimal("0"), ge=0)
    attendance_rule_type: AttendanceRuleType = "no_leave"
    attendance_max_leave_days: Decimal = Field(default=Decimal("0"), ge=0)
    attendance_min_work_days: Decimal = Field(default=Decimal("0"), ge=0)
    attendance_custom_note: str | None = None
    effective_date: date | None = None
    note: str | None = None


class SalarySettingOut(ORMBase):
    id: int
    worker_id: int
    year: int
    month: int
    worker_type_snapshot: str
    monthly_base_salary: Decimal
    standard_work_days: Decimal | None = None
    auto_standard_days: bool
    sunday_multiplier: Decimal
    holiday_dates_json: str | None = None
    daily_wage: Decimal
    seniority_fixed_allowance: Decimal
    seniority_years: Decimal
    seniority_per_year_amount: Decimal
    attendance_bonus_amount: Decimal
    attendance_rule_type: str
    attendance_max_leave_days: Decimal
    attendance_min_work_days: Decimal
    attendance_custom_note: str | None = None
    effective_date: date | None = None
    note: str | None = None
    computed_daily_rate: Decimal = Decimal("0")
    created_at: datetime
    updated_at: datetime | None = None


# --- Attendance ---
class AttendanceCreate(BaseModel):
    worker_id: int | None = None
    work_date: date
    work_units: Decimal = Field(ge=0, le=10)
    daily_rate_override: Decimal | None = Field(default=None, ge=0)
    multiplier: Decimal | None = Field(default=None, ge=0, le=10)
    is_custom_units: bool = False
    note: str | None = None


class AttendanceUpdate(BaseModel):
    work_date: date | None = None
    work_units: Decimal | None = Field(default=None, ge=0, le=10)
    daily_rate_snapshot: Decimal | None = Field(default=None, ge=0)
    multiplier: Decimal | None = Field(default=None, ge=0, le=10)
    is_custom_units: bool | None = None
    note: str | None = None


class AttendanceOut(ORMBase):
    id: int
    worker_id: int
    work_date: date
    year: int
    month: int
    worker_type_snapshot: str
    work_units: Decimal
    daily_rate_snapshot: Decimal
    is_sunday: bool
    multiplier: Decimal
    base_amount: Decimal
    is_custom_units: bool
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


# --- Products & Product Work Records ---
class ProductCreate(BaseModel):
    worker_id: int | None = None
    name: str = Field(min_length=1, max_length=200)
    code: str | None = Field(default=None, max_length=60)
    unit_price: Decimal = Field(ge=0)
    unit: str = Field(default="cái", min_length=1, max_length=50)
    note: str | None = None
    is_active: bool = True


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    code: str | None = Field(default=None, max_length=60)
    unit_price: Decimal | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, min_length=1, max_length=50)
    note: str | None = None
    is_active: bool | None = None


class ProductOut(ORMBase):
    id: int
    worker_id: int
    name: str
    code: str | None = None
    unit_price: Decimal
    unit: str
    note: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime | None = None


class ProductWorkCreate(BaseModel):
    worker_id: int | None = None
    product_id: int
    work_date: date
    quantity: Decimal = Field(gt=0)
    note: str | None = None


class ProductWorkUpdate(BaseModel):
    product_id: int | None = None
    work_date: date | None = None
    quantity: Decimal | None = Field(default=None, gt=0)
    note: str | None = None


class ProductWorkOut(ORMBase):
    id: int
    worker_id: int
    product_id: int | None = None
    work_date: date
    year: int
    month: int
    product_name_snapshot: str
    product_code_snapshot: str | None = None
    unit_snapshot: str
    unit_price_snapshot: Decimal
    quantity: Decimal
    total_amount: Decimal
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


# --- Allowances, Bonuses, Deductions, Advances ---
class AllowanceCreate(BaseModel):
    worker_id: int | None = None
    record_date: date
    name: str = Field(min_length=1, max_length=150)
    category: str = Field(default="khac", max_length=60)
    amount: Decimal = Field(ge=0)
    affected_by_leave: bool = False
    note: str | None = None


class AllowanceUpdate(BaseModel):
    record_date: date | None = None
    name: str | None = Field(default=None, min_length=1, max_length=150)
    category: str | None = Field(default=None, max_length=60)
    amount: Decimal | None = Field(default=None, ge=0)
    affected_by_leave: bool | None = None
    note: str | None = None


class AllowanceOut(ORMBase):
    id: int
    worker_id: int
    record_date: date
    year: int
    month: int
    name: str
    category: str
    amount: Decimal
    affected_by_leave: bool
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


class BonusCreate(BaseModel):
    worker_id: int | None = None
    record_date: date
    name: str = Field(min_length=1, max_length=150)
    category: str = Field(default="khac", max_length=60)
    amount: Decimal = Field(ge=0)
    affected_by_leave: bool = False
    note: str | None = None


class BonusUpdate(BaseModel):
    record_date: date | None = None
    name: str | None = Field(default=None, min_length=1, max_length=150)
    category: str | None = Field(default=None, max_length=60)
    amount: Decimal | None = Field(default=None, ge=0)
    affected_by_leave: bool | None = None
    note: str | None = None


class BonusOut(ORMBase):
    id: int
    worker_id: int
    record_date: date
    year: int
    month: int
    name: str
    category: str
    amount: Decimal
    affected_by_leave: bool
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


class DeductionCreate(BaseModel):
    worker_id: int | None = None
    record_date: date
    name: str = Field(min_length=1, max_length=150)
    category: str = Field(default="khac", max_length=60)
    amount: Decimal = Field(ge=0)
    note: str | None = None


class DeductionUpdate(BaseModel):
    record_date: date | None = None
    name: str | None = Field(default=None, min_length=1, max_length=150)
    category: str | None = Field(default=None, max_length=60)
    amount: Decimal | None = Field(default=None, ge=0)
    note: str | None = None


class DeductionOut(ORMBase):
    id: int
    worker_id: int
    record_date: date
    year: int
    month: int
    name: str
    category: str
    amount: Decimal
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


class AdvanceCreate(BaseModel):
    worker_id: int | None = None
    advance_date: date
    amount: Decimal = Field(gt=0)
    note: str | None = None


class AdvanceUpdate(BaseModel):
    advance_date: date | None = None
    amount: Decimal | None = Field(default=None, gt=0)
    note: str | None = None


class AdvanceOut(ORMBase):
    id: int
    worker_id: int
    advance_date: date
    year: int
    month: int
    amount: Decimal
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


# --- Leave Policies & Leave Records ---
class LeavePolicyCreate(BaseModel):
    worker_id: int | None = None
    leave_type: str = Field(min_length=1, max_length=60)
    label: str = Field(min_length=1, max_length=120)
    salary_impact: ImpactType = "deduct"
    allowance_impact: ImpactType = "keep"
    bonus_impact: ImpactType = "deduct"
    counts_as_absence_for_attendance: bool = True


class LeavePolicyUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=120)
    salary_impact: ImpactType | None = None
    allowance_impact: ImpactType | None = None
    bonus_impact: ImpactType | None = None
    counts_as_absence_for_attendance: bool | None = None


class LeavePolicyOut(ORMBase):
    id: int
    worker_id: int
    leave_type: str
    label: str
    salary_impact: str
    allowance_impact: str
    bonus_impact: str
    counts_as_absence_for_attendance: bool
    is_custom: bool


class LeaveRecordCreate(BaseModel):
    worker_id: int | None = None
    leave_date: date
    leave_type: str = Field(min_length=1, max_length=60)
    custom_leave_name: str | None = Field(default=None, max_length=120)
    leave_days: Decimal = Field(default=Decimal("1.0"), gt=0, le=1)
    salary_impact: ImpactType | None = None
    allowance_impact: ImpactType | None = None
    bonus_impact: ImpactType | None = None
    counts_as_absence: bool | None = None
    allowance_deduction_amount: Decimal = Field(default=Decimal("0"), ge=0)
    bonus_deduction_amount: Decimal = Field(default=Decimal("0"), ge=0)
    note: str | None = None


class LeaveRecordUpdate(BaseModel):
    leave_date: date | None = None
    leave_type: str | None = Field(default=None, min_length=1, max_length=60)
    custom_leave_name: str | None = Field(default=None, max_length=120)
    leave_days: Decimal | None = Field(default=None, gt=0, le=1)
    salary_impact: ImpactType | None = None
    allowance_impact: ImpactType | None = None
    bonus_impact: ImpactType | None = None
    counts_as_absence: bool | None = None
    allowance_deduction_amount: Decimal | None = Field(default=None, ge=0)
    bonus_deduction_amount: Decimal | None = Field(default=None, ge=0)
    note: str | None = None


class LeaveRecordOut(ORMBase):
    id: int
    worker_id: int
    leave_date: date
    year: int
    month: int
    leave_type: str
    custom_leave_name: str | None = None
    leave_days: Decimal
    daily_rate_snapshot: Decimal
    paid_leave_amount: Decimal
    salary_impact: str
    allowance_impact: str
    bonus_impact: str
    counts_as_absence: bool
    allowance_deduction_amount: Decimal
    bonus_deduction_amount: Decimal
    note: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


# --- Combined Daily Entry ---
class DailyProductItemInput(BaseModel):
    product_id: int
    quantity: Decimal = Field(gt=0)
    note: str | None = None


class DailyAllowanceInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    category: str = "khac"
    amount: Decimal = Field(gt=0)
    affected_by_leave: bool = False
    note: str | None = None


class DailyBonusInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    category: str = "khac"
    amount: Decimal = Field(gt=0)
    affected_by_leave: bool = False
    note: str | None = None


class DailyDeductionInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    category: str = "khac"
    amount: Decimal = Field(gt=0)
    note: str | None = None


class DailyEntryBatchCreate(BaseModel):
    worker_id: int | None = None
    entry_date: date
    work_mode: WorkModeType = "daily"
    # Attendance part (daily or combined)
    work_units: Decimal | None = Field(default=None, ge=0, le=10)
    daily_rate_override: Decimal | None = Field(default=None, ge=0)
    multiplier: Decimal | None = Field(default=None, ge=0, le=10)
    is_custom_units: bool = False
    attendance_note: str | None = None
    # Leave part (optional, e.g., when work_units == 0 or 0.5)
    leave_type: str | None = None
    custom_leave_name: str | None = None
    leave_days: Decimal | None = Field(default=None, gt=0, le=1)
    leave_salary_impact: ImpactType | None = None
    leave_allowance_impact: ImpactType | None = None
    leave_bonus_impact: ImpactType | None = None
    leave_allowance_deduction_amount: Decimal = Field(default=Decimal("0"), ge=0)
    leave_bonus_deduction_amount: Decimal = Field(default=Decimal("0"), ge=0)
    leave_note: str | None = None
    # Product items (product or combined)
    products: list[DailyProductItemInput] = Field(default_factory=list)
    # Financial extras
    allowances: list[DailyAllowanceInput] = Field(default_factory=list)
    bonuses: list[DailyBonusInput] = Field(default_factory=list)
    deductions: list[DailyDeductionInput] = Field(default_factory=list)
    advance_amount: Decimal | None = Field(default=None, gt=0)
    advance_note: str | None = None


# --- Summaries & Dashboard ---
class MonthlySummaryOut(ORMBase):
    worker_id: int
    year: int
    month: int
    total_work_days: Decimal
    sunday_work_days: Decimal
    total_paid_leave_days: Decimal
    total_unpaid_leave_days: Decimal
    total_product_quantity: Decimal
    daily_income: Decimal
    sunday_income: Decimal
    paid_leave_income: Decimal
    product_income: Decimal
    seniority_allowance_total: Decimal
    other_allowances_total: Decimal
    leave_allowance_deduction: Decimal
    total_allowances: Decimal
    attendance_bonus_earned: Decimal
    attendance_bonus_qualified: bool
    attendance_bonus_reason: str | None = None
    other_bonuses_total: Decimal
    leave_bonus_deduction: Decimal
    total_bonuses: Decimal
    total_advances: Decimal
    total_deductions: Decimal
    gross_income: Decimal
    net_income: Decimal


class YearlyMonthItem(BaseModel):
    month: int
    month_label: str
    total_work_days: Decimal
    total_product_quantity: Decimal
    daily_income: Decimal
    paid_leave_income: Decimal
    product_income: Decimal
    total_allowances: Decimal
    total_bonuses: Decimal
    total_advances: Decimal
    total_deductions: Decimal
    gross_income: Decimal
    net_income: Decimal
    change_from_prev_month: Decimal | None = None
    change_percent_from_prev_month: float | None = None


class YearlySummaryOut(BaseModel):
    worker_id: int
    year: int
    total_work_days: Decimal
    total_product_quantity: Decimal
    daily_income: Decimal
    product_income: Decimal
    total_allowances: Decimal
    total_bonuses: Decimal
    total_advances: Decimal
    total_deductions: Decimal
    gross_income: Decimal
    net_income: Decimal
    average_monthly_net: Decimal
    highest_month: YearlyMonthItem | None = None
    lowest_month: YearlyMonthItem | None = None
    months: list[YearlyMonthItem]
    available_years: list[int]


class TimelineItem(BaseModel):
    record_type: Literal[
        "attendance",
        "product",
        "leave",
        "allowance",
        "bonus",
        "deduction",
        "advance",
    ]
    id: int
    record_date: date
    title: str
    subtitle: str | None = None
    quantity_label: str | None = None
    amount: Decimal
    is_positive: bool
    note: str | None = None
    raw_data: dict[str, Any] = Field(default_factory=dict)


class DashboardOut(BaseModel):
    worker: WorkerOut
    year: int
    month: int
    salary_setting: SalarySettingOut | None = None
    summary: MonthlySummaryOut
    recent_records: list[TimelineItem]
    needs_month_setup: bool
