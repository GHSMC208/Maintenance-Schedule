import {
  ArrowRight,
  BriefcaseMedical,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Droplets,
  Eye,
  Flame,
  FlaskConical,
  KeyRound,
  Package,
  Pill,
  Printer,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { MAX_STAFF_PER_TASK } from '../data/initialWardData';
import type { CategoryMeta, WardAccessControlState, WardStaffMember } from '../types/ward';
import { getTodayIso } from '../utils/dateUtils';
import { getCategoryColorKey, MODULE_THEMES } from '../utils/moduleTheme';
import { FULL_MONTH_NAMES, SHORT_MONTH_NAMES } from './AdminStaffAssignmentsView';
import type { NavSectionId } from './Sidebar';

interface StaffMyPlanViewProps {
  staff: WardStaffMember;
  accessControl: WardAccessControlState;
  categories: CategoryMeta[];
  categoryAlertCounts: Record<string, number>;
  envAlertCount: number;
  onNavigate: (nav: NavSectionId) => void;
  onOpenChangePassword?: () => void;
}

interface MonthlyTaskRow {
  moduleKey: string;
  navId: NavSectionId;
  label: string;
  description: string;
  alertCount: number;
  icon: typeof Stethoscope;
  theme: (typeof MODULE_THEMES)[keyof typeof MODULE_THEMES];
}

function getCategoryIcon(id: string) {
  switch (id) {
    case 'equipment':
      return Stethoscope;
    case 'store':
      return Package;
    case 'prep-room':
      return FlaskConical;
    case 'blood-trolley':
      return Droplets;
    case 'procedure-trolley':
      return BriefcaseMedical;
    case 'iv-meds':
      return Pill;
    case 'transfer-bag':
      return Siren;
    default:
      return ShieldCheck;
  }
}

function getFirstName(fullName: string): string {
  const cleaned = fullName.replace(/^(RN|Dr\.?|Sr\.?|Mr\.?|Ms\.?)\s+/i, '').trim();
  return cleaned.split(/\s+/)[0] || fullName;
}

export function StaffMyPlanView({
  staff,
  accessControl,
  categories,
  categoryAlertCounts,
  envAlertCount,
  onNavigate,
  onOpenChangePassword,
}: StaffMyPlanViewProps) {
  const today = getTodayIso();
  const currentYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const currentMonth = Number(today.slice(5, 7)) || new Date().getMonth() + 1;

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [planFilter, setPlanFilter] = useState<'my-tasks' | 'all-staff'>('all-staff');
  const [focusedMonth, setFocusedMonth] = useState<number | null>(null);

  const activeStaffById = useMemo(() => {
    const map = new Map<string, WardStaffMember>();
    for (const member of accessControl.staffMembers) {
      if (member.status === 'active') {
        map.set(member.id, member);
      }
    }
    return map;
  }, [accessControl.staffMembers]);

  const allMonthlyRows = useMemo<MonthlyTaskRow[]>(() => {
    const invRows: MonthlyTaskRow[] = categories.map((cat) => ({
      moduleKey: `inv:${cat.id}`,
      navId: `inv:${cat.id}`,
      label: cat.shortLabel || cat.label,
      description: cat.description || 'Monthly inventory & expiry check',
      alertCount: categoryAlertCounts[cat.id] || 0,
      icon: getCategoryIcon(cat.id),
      theme: MODULE_THEMES[getCategoryColorKey(cat.id)],
    }));

    return [
      ...invRows,
      {
        moduleKey: 'environmental',
        navId: 'environmental',
        label: 'Environmental & Fire',
        description: 'Monthly environmental safety & fire hazard inspection round',
        alertCount: envAlertCount,
        icon: Flame,
        theme: MODULE_THEMES.orange,
      },
    ];
  }, [categories, categoryAlertCounts, envAlertCount]);

  const getAssignedStaff = (year: number, month: number, moduleKey: string): WardStaffMember[] => {
    const rawIds = accessControl.annualPlan?.[year]?.[month]?.[moduleKey] || [];
    return rawIds
      .map((id) => activeStaffById.get(id))
      .filter((m): m is WardStaffMember => Boolean(m))
      .slice(0, MAX_STAFF_PER_TASK);
  };

  // Current calendar month assignments for the signed-in staff
  const currentMonthAssignments = useMemo(() => {
    const assignedToMe: Array<{ row: MonthlyTaskRow; team: WardStaffMember[] }> = [];
    const viewOnlyOthers: Array<{ row: MonthlyTaskRow; team: WardStaffMember[] }> = [];

    for (const row of allMonthlyRows) {
      const team = getAssignedStaff(currentYear, currentMonth, row.moduleKey);
      if (team.some((m) => m.id === staff.id)) {
        assignedToMe.push({ row, team });
      } else {
        viewOnlyOthers.push({ row, team });
      }
    }

    return { assignedToMe, viewOnlyOthers };
  }, [allMonthlyRows, accessControl.annualPlan, currentYear, currentMonth, staff.id, activeStaffById]);

  // Month-by-month summary for the selected year for this staff member
  const yearlyMonthSummary = useMemo(() => {
    return FULL_MONTH_NAMES.map((fullName, idx) => {
      const monthNum = idx + 1;
      const myTasks = allMonthlyRows.filter((row) =>
        getAssignedStaff(selectedYear, monthNum, row.moduleKey).some((m) => m.id === staff.id)
      );
      return {
        monthNum,
        shortName: SHORT_MONTH_NAMES[idx],
        fullName,
        myTasks,
      };
    });
  }, [allMonthlyRows, accessControl.annualPlan, selectedYear, staff.id, activeStaffById]);

  const totalYearlySlots = useMemo(
    () => yearlyMonthSummary.reduce((sum, m) => sum + m.myTasks.length, 0),
    [yearlyMonthSummary]
  );

  const monthsWithTasksCount = useMemo(
    () => yearlyMonthSummary.filter((m) => m.myTasks.length > 0).length,
    [yearlyMonthSummary]
  );

  const nextAssignedMonthLabel = useMemo(() => {
    const upcoming = yearlyMonthSummary.find(
      (m) =>
        m.myTasks.length > 0 &&
        (selectedYear > currentYear || (selectedYear === currentYear && m.monthNum > currentMonth))
    );
    return upcoming ? `${upcoming.shortName} ${selectedYear}` : 'None scheduled';
  }, [yearlyMonthSummary, selectedYear, currentYear, currentMonth]);

  const visibleTableRows = useMemo(() => {
    if (planFilter === 'all-staff') return allMonthlyRows;
    return allMonthlyRows.filter((row) =>
      SHORT_MONTH_NAMES.some((_, idx) =>
        getAssignedStaff(selectedYear, idx + 1, row.moduleKey).some((m) => m.id === staff.id)
      )
    );
  }, [allMonthlyRows, planFilter, selectedYear, staff.id, accessControl.annualPlan, activeStaffById]);

  const yearOptions = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];

  return (
    <div className="space-y-6">
      {/* Staff Welcome & Monthly Summary Banner */}
      <section className="no-print rounded-xl bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-600 text-white p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-100 text-xs font-medium uppercase tracking-wider">
              <UserCheck className="w-4 h-4" />
              Signed-In Staff Workspace · Ward 208
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              Welcome, {staff.name}
            </h2>
            {staff.email && (
              <div className="text-xs font-mono text-emerald-100/95">{staff.email}</div>
            )}
            <p className="text-sm text-emerald-50/95 max-w-2xl">
              Here are your assigned tasks for{' '}
              <strong>
                {FULL_MONTH_NAMES[currentMonth - 1]} {currentYear}
              </strong>{' '}
              and your full <strong>{selectedYear} Yearly Plan</strong>. You can edit any task
              assigned to you during its active month, and view all other monthly sections.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenChangePassword && (
              <button
                type="button"
                onClick={onOpenChangePassword}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white ring-1 ring-white/30 text-xs font-semibold transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                Change Password
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-teal-800 hover:bg-emerald-50 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print My {selectedYear} Plan
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">
              {SHORT_MONTH_NAMES[currentMonth - 1]} {currentYear} Tasks
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {currentMonthAssignments.assignedToMe.length} / {allMonthlyRows.length} assigned
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">
              My {selectedYear} Total Slots
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {totalYearlySlots} task-months
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">
              Active Months ({selectedYear})
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {monthsWithTasksCount} / 12 months
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">Next Scheduled Month</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {nextAssignedMonthLabel}
            </div>
          </div>
        </div>
      </section>

      {/* Official Print Header */}
      <div className="hidden print:block pb-3 border-b-2 border-slate-900">
        <h1 className="text-base font-bold text-slate-950">
          Ward 208 — Staff Monthly &amp; Yearly Task Plan ({selectedYear})
        </h1>
        <p className="text-xs text-slate-700">
          Staff Member: <strong>{staff.name}</strong> ({staff.roleTitle}) · Current Month:{' '}
          <strong>
            {FULL_MONTH_NAMES[currentMonth - 1]} {currentYear}
          </strong>
        </p>
      </div>

      {/* SECTION 1: CURRENT MONTHLY TASKS */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                My Current Monthly Tasks — {FULL_MONTH_NAMES[currentMonth - 1]} {currentYear}
              </h3>
              <p className="text-xs text-slate-600">
                You are authorized to perform and update these monthly Inventory, Expiry &amp;
                Environmental/Fire tasks this month.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold font-mono tabular-nums">
            {currentMonthAssignments.assignedToMe.length} Active This Month
          </span>
        </div>

        <div className="p-5">
          {currentMonthAssignments.assignedToMe.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {currentMonthAssignments.assignedToMe.map(({ row, team }) => {
                const Icon = row.icon;
                const teammates = team.filter((m) => m.id !== staff.id);
                return (
                  <div
                    key={row.moduleKey}
                    className="rounded-xl border border-emerald-200/90 bg-gradient-to-b from-white to-emerald-50/25 p-4 flex flex-col justify-between gap-3 hover:border-emerald-400 hover:shadow-sm transition-all"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${row.theme.iconSolid}`}
                          >
                            <Icon className="w-4.5 h-4.5" />
                          </span>
                          <div className="min-w-0">
                            <h4 className="text-sm font-semibold text-slate-900 truncate">
                              {row.label}
                            </h4>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" />
                              Assigned to you · Can Edit
                            </span>
                          </div>
                        </div>
                        {row.alertCount > 0 ? (
                          <span className="shrink-0 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold font-mono tabular-nums">
                            {row.alertCount} alert{row.alertCount === 1 ? '' : 's'}
                          </span>
                        ) : (
                          <span className="shrink-0 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                            Clear
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2">{row.description}</p>

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                        <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">
                          {teammates.length > 0
                            ? `Team: You, ${teammates.map((t) => getFirstName(t.name)).join(', ')}`
                            : 'Assigned individually this month'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate(row.navId)}
                      className={`no-print w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${row.theme.primaryBtn}`}
                    >
                      Open &amp; Complete Task
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-800">
                No monthly Inventory or Environmental tasks assigned to you in{' '}
                {FULL_MONTH_NAMES[currentMonth - 1]} {currentYear}.
              </p>
              <p className="text-xs text-slate-500">
                You can still view all monthly inventory areas below and complete any Ward
                Operations tasks from the sidebar. Check your yearly plan below to see your upcoming
                months.
              </p>
            </div>
          )}

          {/* Other Monthly Tasks (View-Only This Month) */}
          {currentMonthAssignments.viewOnlyOthers.length > 0 && (
            <div className="no-print mt-5 pt-4 border-t border-slate-200/80">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Eye className="w-3.5 h-3.5 text-sky-600" />
                  Other Monthly Tasks in {SHORT_MONTH_NAMES[currentMonth - 1]} (View-Only)
                </span>
                <span className="text-[11px] text-slate-500">
                  Assigned to other ward staff this month
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentMonthAssignments.viewOnlyOthers.map(({ row, team }) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.moduleKey}
                      type="button"
                      onClick={() => onNavigate(row.navId)}
                      title={
                        team.length > 0
                          ? `Assigned this month to: ${team.map((t) => t.name).join(', ')}`
                          : 'Unassigned this month (Admin only)'
                      }
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs text-slate-700 transition-colors cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${row.theme.iconSoft}`}
                      >
                        <Icon className="w-3 h-3" />
                      </span>
                      <span className="font-medium">{row.label}</span>
                      {team.length > 0 && (
                        <span className="text-[10px] text-slate-500 hidden sm:inline">
                          ({team.map((t) => getFirstName(t.name)).join(', ')})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2: YEARLY PLAN TASKS (12-MONTH OVERVIEW & MATRIX) */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-violet-50/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Yearly Plan Tasks — {selectedYear} (Jan – Dec)
              </h3>
              <p className="text-xs text-slate-600">
                Your scheduled months are highlighted in green. Click any task row to open that
                module.
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {/* Filter Toggle: My Tasks Only vs Full Ward Plan */}
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-md p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setPlanFilter('all-staff')}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  planFilter === 'all-staff'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Full Ward Plan
              </button>
              <button
                type="button"
                onClick={() => setPlanFilter('my-tasks')}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  planFilter === 'my-tasks'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                My Tasks Only
              </button>
            </div>

            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setFocusedMonth(null);
              }}
              aria-label="Select yearly plan year"
              className="px-2.5 py-1.5 text-xs font-semibold font-mono bg-white border border-violet-300 rounded-md text-violet-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr} {yr === currentYear ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 12-Month Personal Quick-Glance Strip */}
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              My {selectedYear} Monthly Breakdown
            </span>
            {focusedMonth !== null && (
              <button
                type="button"
                onClick={() => setFocusedMonth(null)}
                className="no-print text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer"
              >
                Clear month highlight
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2">
            {yearlyMonthSummary.map((m) => {
              const isCurrentCol = selectedYear === currentYear && m.monthNum === currentMonth;
              const isFocused = focusedMonth === m.monthNum;
              const hasTasks = m.myTasks.length > 0;
              return (
                <button
                  key={m.shortName}
                  type="button"
                  onClick={() =>
                    setFocusedMonth((prev) => (prev === m.monthNum ? null : m.monthNum))
                  }
                  title={
                    hasTasks
                      ? `${m.fullName} ${selectedYear}: ${m.myTasks.map((t) => t.label).join(', ')}`
                      : `${m.fullName} ${selectedYear}: No tasks assigned`
                  }
                  className={`rounded-lg border px-2 py-2 text-left transition-all cursor-pointer ${
                    isFocused
                      ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                      : isCurrentCol
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : hasTasks
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950 hover:border-emerald-400'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wide">
                      {m.shortName}
                    </span>
                    <span
                      className={`text-[10px] font-mono tabular-nums font-semibold px-1 rounded ${
                        isFocused || isCurrentCol
                          ? 'bg-white/20 text-white'
                          : hasTasks
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {m.myTasks.length}
                    </span>
                  </div>
                  <div
                    className={`mt-1 text-[10px] truncate ${
                      isFocused || isCurrentCol
                        ? 'text-white/90'
                        : hasTasks
                          ? 'text-emerald-800'
                          : 'text-slate-400'
                    }`}
                  >
                    {hasTasks ? m.myTasks[0].label : 'Free'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full 12-Month Matrix Table */}
        <div className="overflow-x-auto">
          {visibleTableRows.length > 0 ? (
            <table className="w-full text-left border-collapse text-xs min-w-[1020px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-700 border-r border-slate-200 min-w-[205px]">
                    Monthly Task ({selectedYear})
                  </th>
                  {SHORT_MONTH_NAMES.map((mLabel, idx) => {
                    const monthNum = idx + 1;
                    const isCur = selectedYear === currentYear && monthNum === currentMonth;
                    const isFocused = focusedMonth === monthNum;
                    return (
                      <th
                        key={mLabel}
                        className={`px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider border-r border-slate-200/70 last:border-r-0 min-w-[78px] ${
                          isFocused
                            ? 'bg-violet-600 text-white'
                            : isCur
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600'
                        }`}
                      >
                        <div>{mLabel}</div>
                        {isCur && (
                          <div className="text-[9px] font-medium text-emerald-100 normal-case">
                            Now
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleTableRows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <tr key={row.moduleKey} className="hover:bg-slate-50/50">
                      <td className="sticky left-0 z-10 bg-white px-4 py-2.5 font-semibold text-slate-900 border-r border-slate-200">
                        <button
                          type="button"
                          onClick={() => onNavigate(row.navId)}
                          className="flex items-center gap-2 text-left hover:text-teal-700 transition-colors max-w-[195px] cursor-pointer"
                          title={`Open ${row.label}`}
                        >
                          <span
                            className={`w-6 h-6 rounded flex items-center justify-center shrink-0 ${row.theme.iconSoft}`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                          <span className="truncate">{row.label}</span>
                        </button>
                      </td>
                      {SHORT_MONTH_NAMES.map((mLabel, idx) => {
                        const monthNum = idx + 1;
                        const team = getAssignedStaff(selectedYear, monthNum, row.moduleKey);
                        const isMine = team.some((m) => m.id === staff.id);
                        const isCur = selectedYear === currentYear && monthNum === currentMonth;
                        const isFocused = focusedMonth === monthNum;

                        return (
                          <td
                            key={`${row.moduleKey}-${mLabel}`}
                            title={
                              team.length > 0
                                ? `${row.label} — ${FULL_MONTH_NAMES[idx]} ${selectedYear}: ${team.map((m) => m.name).join(', ')}`
                                : `${row.label} — ${FULL_MONTH_NAMES[idx]} ${selectedYear}: Unassigned`
                            }
                            className={`px-2 py-2 text-[10px] border-r border-slate-100 last:border-r-0 align-top ${
                              isMine
                                ? isCur || isFocused
                                  ? 'bg-emerald-200/80 text-emerald-950 font-semibold'
                                  : 'bg-emerald-100/75 text-emerald-950 font-semibold'
                                : isFocused
                                  ? 'bg-violet-50/70 text-slate-500'
                                  : isCur
                                    ? 'bg-emerald-50/35 text-slate-500'
                                    : 'text-slate-500'
                            }`}
                          >
                            {planFilter === 'my-tasks' ? (
                              isMine ? (
                                <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  Assigned
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )
                            ) : team.length > 0 ? (
                              <div className="space-y-0.5">
                                {team.map((member) => {
                                  const isMe = member.id === staff.id;
                                  return (
                                    <div
                                      key={member.id}
                                      className={`truncate ${
                                        isMe ? 'text-emerald-900 font-bold' : 'text-slate-600'
                                      }`}
                                    >
                                      {isMe ? `${getFirstName(member.name)} (You)` : getFirstName(member.name)}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">
              You have no tasks assigned in the {selectedYear} plan yet. Switch to{' '}
              <button
                type="button"
                onClick={() => setPlanFilter('all-staff')}
                className="font-semibold text-violet-700 hover:underline cursor-pointer"
              >
                Full Ward Plan
              </button>{' '}
              to view all ward assignments.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
