import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { MAX_STAFF_PER_TASK } from '../data/initialWardData';
import type { CategoryMeta, WardAccessControlState, WardStaffMember } from '../types/ward';
import { getTodayIso } from '../utils/dateUtils';
import {
  DEFAULT_STAFF_PASSWORD,
  deriveHospitalLocalPart,
  ensureHospitalAccountEmail,
  extractHospitalLocalPart,
  HOSPITAL_ACCOUNT_DOMAIN,
  isValidAccountPassword,
  MIN_PASSWORD_LENGTH,
} from '../utils/hospitalAccount';

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface AdminStaffAssignmentsViewProps {
  accessControl: WardAccessControlState;
  categories: CategoryMeta[];
  onAddStaff: (member: Omit<WardStaffMember, 'id'>) => string;
  onUpdateStaff: (staffId: string, patch: Partial<Omit<WardStaffMember, 'id'>>) => void;
  onDeleteStaff: (staffId: string) => void;
  onSetAnnualTaskStaff: (
    year: number,
    month: number,
    moduleKey: string,
    staffIds: string[]
  ) => void;
  onCopyAnnualTaskAcrossYear: (
    year: number,
    sourceMonth: number,
    moduleKey: string,
    overrideStaffIds?: string[]
  ) => void;
  onCopyAnnualMonthToAllMonths: (year: number, sourceMonth: number) => void;
  onAutoRotateAnnualPlan: (year: number, moduleKeys: string[], staffPerTask?: number) => void;
  onUpdateAdminCredentials: (patch: {
    adminDisplayName?: string;
    adminUsername?: string;
    adminPassword?: string;
  }) => void;
  onResolvePasswordReset: (
    requestId: string,
    newPassword: string,
    resolvedBy?: string
  ) => boolean;
  onDismissPasswordReset: (requestId: string) => void;
  focusStaffTabSignal?: number;
  onSignOutAdmin: () => void;
}

type AdminTab = 'annual-plan' | 'staff' | 'security';

interface PlanRowDef {
  moduleKey: string;
  label: string;
}

function getShortStaffDisplay(name: string): string {
  const cleaned = name.replace(/^(RN|Dr\.?|Sr\.?|Mr\.?|Ms\.?)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length === 0) return name;
  if (parts.length === 1) return parts[0].slice(0, 10);
  return `${parts[0]} ${parts[1][0]}.`;
}

export function AdminStaffAssignmentsView({
  accessControl,
  categories,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onSetAnnualTaskStaff,
  onCopyAnnualTaskAcrossYear,
  onCopyAnnualMonthToAllMonths,
  onAutoRotateAnnualPlan,
  onUpdateAdminCredentials,
  onResolvePasswordReset,
  onDismissPasswordReset,
  focusStaffTabSignal = 0,
  onSignOutAdmin,
}: AdminStaffAssignmentsViewProps) {
  const today = getTodayIso();
  const currentYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const currentMonth = Number(today.slice(5, 7)) || new Date().getMonth() + 1;

  const [activeTab, setActiveTab] = useState<AdminTab>('annual-plan');
  const [resetPwdDrafts, setResetPwdDrafts] = useState<Record<string, string>>({});
  const [resetPwdErrors, setResetPwdErrors] = useState<Record<string, string>>({});
  const [resetSuccessNotice, setResetSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (focusStaffTabSignal > 0) {
      setActiveTab('staff');
    }
  }, [focusStaffTabSignal]);

  const pendingResetRequests = useMemo(
    () => (accessControl.passwordResetRequests || []).filter((r) => r.status === 'pending'),
    [accessControl.passwordResetRequests]
  );

  const pendingResetStaffIds = useMemo(
    () => new Set(pendingResetRequests.map((r) => r.staffId)),
    [pendingResetRequests]
  );

  const generateSixDigitCode = () => String(Math.floor(100000 + Math.random() * 900000));

  const handleResolveReset = (reqId: string, staffName: string, accountEmail: string) => {
    const draft = (resetPwdDrafts[reqId] ?? '').trim();
    if (!isValidAccountPassword(draft)) {
      setResetPwdErrors((prev) => ({
        ...prev,
        [reqId]: `Password must be at least ${MIN_PASSWORD_LENGTH} digits/characters.`,
      }));
      return;
    }
    const ok = onResolvePasswordReset(reqId, draft, accessControl.adminDisplayName);
    if (ok) {
      setResetPwdDrafts((prev) => {
        const next = { ...prev };
        delete next[reqId];
        return next;
      });
      setResetPwdErrors((prev) => {
        const next = { ...prev };
        delete next[reqId];
        return next;
      });
      setResetSuccessNotice(
        `Password reset for ${staffName} (${accountEmail}). New temporary password: ${draft} — they can sign in now and change it from their account.`
      );
    }
  };
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [moduleSearch, setModuleSearch] = useState('');
  const [rotateStaffPerTask, setRotateStaffPerTask] = useState<number>(2);
  const [copySourceMonth, setCopySourceMonth] = useState<number>(currentMonth);
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);

  // Cell editor modal state (assign 1-4 staff for a single Task x Month)
  const [editingCell, setEditingCell] = useState<{
    moduleKey: string;
    label: string;
    month: number;
  } | null>(null);
  const [draftCellStaffIds, setDraftCellStaffIds] = useState<string[]>([]);

  // Add / Edit Staff Modal state
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState('Staff Nurse');
  const [formEmailLocal, setFormEmailLocal] = useState('');
  const [emailManuallyEdited, setEmailManuallyEdited] = useState(false);
  const [formPassword, setFormPassword] = useState(DEFAULT_STAFF_PASSWORD);
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffFormError, setStaffFormError] = useState('');
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');

  // Inline delete confirmation state (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin credentials form state
  const [adminDisplayName, setAdminDisplayName] = useState(accessControl.adminDisplayName);
  const [adminUsernameLocal, setAdminUsernameLocal] = useState(() =>
    extractHospitalLocalPart(accessControl.adminUsername)
  );
  const [adminPassword, setAdminPassword] = useState(accessControl.adminPassword);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminCredError, setAdminCredError] = useState('');
  const [credentialsSaved, setCredentialsSaved] = useState(false);

  useEffect(() => {
    setAdminDisplayName(accessControl.adminDisplayName);
    setAdminUsernameLocal(extractHospitalLocalPart(accessControl.adminUsername));
    setAdminPassword(accessControl.adminPassword);
  }, [accessControl.adminDisplayName, accessControl.adminUsername, accessControl.adminPassword]);

  const activeStaffMembers = useMemo(
    () => accessControl.staffMembers.filter((s) => s.status === 'active'),
    [accessControl.staffMembers]
  );

  const staffById = useMemo(() => {
    const map = new Map<string, WardStaffMember>();
    for (const s of accessControl.staffMembers) {
      map.set(s.id, s);
    }
    return map;
  }, [accessControl.staffMembers]);

  const allPlanRows = useMemo<PlanRowDef[]>(() => {
    const inv: PlanRowDef[] = categories.map((c) => ({
      moduleKey: `inv:${c.id}`,
      label: c.shortLabel || c.label,
    }));
    return [
      ...inv,
      {
        moduleKey: 'environmental',
        label: 'Environmental & Fire',
      },
    ];
  }, [categories]);

  const filteredPlanRows = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return allPlanRows.filter((row) => {
      if (q && !row.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allPlanRows, moduleSearch]);

  const yearPlan = accessControl.annualPlan?.[selectedYear] || {};

  const getCellStaffIds = (month: number, moduleKey: string): string[] => {
    const raw = yearPlan[month]?.[moduleKey] || [];
    return raw
      .filter((id) => {
        const s = staffById.get(id);
        return Boolean(s && s.status === 'active');
      })
      .slice(0, MAX_STAFF_PER_TASK);
  };

  const yearStats = useMemo(() => {
    const totalCells = allPlanRows.length * 12;
    let coveredCells = 0;
    let currentMonthCovered = 0;
    for (let m = 1; m <= 12; m += 1) {
      for (const row of allPlanRows) {
        const ids = getCellStaffIds(m, row.moduleKey);
        if (ids.length >= 1) {
          coveredCells += 1;
          if (selectedYear === currentYear && m === currentMonth) {
            currentMonthCovered += 1;
          }
        }
      }
    }
    return {
      totalCells,
      coveredCells,
      currentMonthCovered,
      totalModules: allPlanRows.length,
    };
  }, [allPlanRows, yearPlan, staffById, selectedYear, currentYear, currentMonth]);

  const openCellModal = (row: PlanRowDef, month: number) => {
    setEditingCell({ moduleKey: row.moduleKey, label: row.label, month });
    setDraftCellStaffIds(getCellStaffIds(month, row.moduleKey));
  };

  const toggleDraftStaff = (staffId: string) => {
    setDraftCellStaffIds((prev) => {
      if (prev.includes(staffId)) {
        return prev.filter((id) => id !== staffId);
      }
      if (prev.length >= MAX_STAFF_PER_TASK) {
        return prev;
      }
      return [...prev, staffId];
    });
  };

  const handleSelectAllDraftStaff = () => {
    setDraftCellStaffIds((prev) => {
      const merged = [...prev];
      for (const member of activeStaffMembers) {
        if (merged.length >= MAX_STAFF_PER_TASK) break;
        if (!merged.includes(member.id)) {
          merged.push(member.id);
        }
      }
      return merged;
    });
  };

  const handleClearAllDraftStaff = () => {
    setDraftCellStaffIds([]);
  };

  const handleSaveCell = () => {
    if (!editingCell) return;
    onSetAnnualTaskStaff(selectedYear, editingCell.month, editingCell.moduleKey, draftCellStaffIds);
    setPlanFeedback(
      `Updated ${editingCell.label} for ${FULL_MONTH_NAMES[editingCell.month - 1]} ${selectedYear} (${draftCellStaffIds.length}/${MAX_STAFF_PER_TASK} staff assigned).`
    );
    setEditingCell(null);
  };

  const handleApplyCellToAllMonths = () => {
    if (!editingCell) return;
    onCopyAnnualTaskAcrossYear(
      selectedYear,
      editingCell.month,
      editingCell.moduleKey,
      draftCellStaffIds
    );
    setPlanFeedback(
      `Applied ${draftCellStaffIds.length} assigned staff on "${editingCell.label}" across all 12 months of ${selectedYear}.`
    );
    setEditingCell(null);
  };

  const handleAutoRotate = () => {
    const keys = allPlanRows.map((r) => r.moduleKey);
    const capped = Math.max(
      1,
      Math.min(MAX_STAFF_PER_TASK, rotateStaffPerTask, activeStaffMembers.length || 1)
    );
    onAutoRotateAnnualPlan(selectedYear, keys, capped);
    setPlanFeedback(
      `Auto-rotated ${activeStaffMembers.length} active staff across all 12 months of ${selectedYear} (${capped} staff per task).`
    );
  };

  const handleCopyMonthAcrossYear = () => {
    onCopyAnnualMonthToAllMonths(selectedYear, copySourceMonth);
    setPlanFeedback(
      `Copied ${FULL_MONTH_NAMES[copySourceMonth - 1]} ${selectedYear} assignments to all 12 months of ${selectedYear}.`
    );
  };

  const openAddStaffModal = () => {
    setEditingStaffId(null);
    setFormName('');
    setFormRole('Staff Nurse');
    setFormEmailLocal('');
    setEmailManuallyEdited(false);
    setFormPassword(DEFAULT_STAFF_PASSWORD);
    setShowStaffPassword(false);
    setStaffFormError('');
    setFormStatus('active');
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (member: WardStaffMember) => {
    setEditingStaffId(member.id);
    setFormName(member.name);
    setFormRole(member.roleTitle);
    setFormEmailLocal(
      extractHospitalLocalPart(
        member.email || deriveHospitalLocalPart(member.name, 'staff')
      )
    );
    setEmailManuallyEdited(true);
    setFormPassword(member.password || DEFAULT_STAFF_PASSWORD);
    setShowStaffPassword(false);
    setStaffFormError('');
    setFormStatus(member.status);
    setStaffModalOpen(true);
  };

  const handleSaveStaffModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = formName.trim();
    if (!cleanedName) return;
    if (!isValidAccountPassword(formPassword)) {
      setStaffFormError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} digits/characters.`
      );
      return;
    }
    const normalizedEmail = ensureHospitalAccountEmail(
      formEmailLocal,
      deriveHospitalLocalPart(cleanedName, 'staff')
    );
    const cleanedPassword = formPassword.trim();
    if (editingStaffId) {
      onUpdateStaff(editingStaffId, {
        name: cleanedName,
        roleTitle: formRole.trim() || 'Staff Nurse',
        email: normalizedEmail,
        password: cleanedPassword,
        status: formStatus,
      });
    } else {
      onAddStaff({
        name: cleanedName,
        roleTitle: formRole.trim() || 'Staff Nurse',
        email: normalizedEmail,
        password: cleanedPassword,
        status: formStatus,
        taskPermissions: { history: 'view' },
        inventoryPermissions: {},
      });
    }
    setStaffFormError('');
    setStaffModalOpen(false);
  };

  const handleSaveAdminCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAccountPassword(adminPassword)) {
      setAdminCredError(
        `Admin password must be at least ${MIN_PASSWORD_LENGTH} digits/characters.`
      );
      return;
    }
    setAdminCredError('');
    const normalizedAdminUsername = ensureHospitalAccountEmail(adminUsernameLocal, 'admin');
    setAdminUsernameLocal(extractHospitalLocalPart(normalizedAdminUsername));
    onUpdateAdminCredentials({
      adminDisplayName: adminDisplayName.trim() || 'Ward Admin',
      adminUsername: normalizedAdminUsername,
      adminPassword: adminPassword.trim(),
    });
    setCredentialsSaved(true);
    setTimeout(() => setCredentialsSaved(false), 3000);
  };

  const countStaffMonthTasks = (staffId: string, year: number, month: number): number => {
    const monthMap = accessControl.annualPlan?.[year]?.[month] || {};
    return allPlanRows.filter((row) => (monthMap[row.moduleKey] || []).includes(staffId)).length;
  };

  const countStaffYearSlots = (staffId: string, year: number): number => {
    let total = 0;
    const yr = accessControl.annualPlan?.[year] || {};
    for (let m = 1; m <= 12; m += 1) {
      const monthMap = yr[m] || {};
      for (const row of allPlanRows) {
        if ((monthMap[row.moduleKey] || []).includes(staffId)) total += 1;
      }
    }
    return total;
  };

  const yearOptions = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="no-print rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-violet-100 text-xs font-medium uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Admin Control Center · Ward 208
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              Full Year Staff Plan &amp; Admin Control
            </h2>
            <p className="text-sm text-violet-100/95 max-w-2xl">
              Assign <strong>1–4 staff members</strong> to each monthly{' '}
              <strong>Inventory &amp; Expiry</strong> and <strong>Environmental &amp; Fire</strong>{' '}
              task across all 12 months. During each month,{' '}
              <strong>only the assigned staff can edit/perform that task</strong> (other staff can
              view). Ward Operations tasks remain open to all active ward staff.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-violet-700 hover:bg-violet-50 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Staff
            </button>
            <button
              type="button"
              onClick={onSignOutAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white ring-1 ring-white/30 text-xs font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out Admin
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">Staff per Task Limit</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              1 – {MAX_STAFF_PER_TASK} Staff / Month
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">Active Ward Staff</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {activeStaffMembers.length} / {accessControl.staffMembers.length}
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">
              {selectedYear} Annual Coverage
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {yearStats.coveredCells} / {yearStats.totalCells} slots
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">
              Active Month ({SHORT_MONTH_NAMES[currentMonth - 1]} {currentYear})
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {selectedYear === currentYear
                ? `${yearStats.currentMonthCovered} / ${yearStats.totalModules} tasks assigned`
                : `${yearStats.totalModules} tasks tracked`}
            </div>
          </div>
        </div>
      </section>

      {/* Tabs Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1.5 bg-white p-1 rounded-lg border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab('annual-plan')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'annual-plan'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            Full Year Plan (12 Months)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'staff'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Staff Directory ({accessControl.staffMembers.length})
            {pendingResetRequests.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums ${
                  activeTab === 'staff'
                    ? 'bg-amber-300 text-amber-950'
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}
              >
                {pendingResetRequests.length} reset
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'security'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Admin Account &amp; Rules
          </button>
        </div>

        {activeTab === 'annual-plan' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Plan Year:</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Select annual plan year"
              className="px-3 py-1.5 text-xs font-semibold font-mono bg-white border border-violet-300 rounded-md text-violet-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr} {yr === currentYear ? '(Current)' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print {selectedYear} Plan
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: FULL YEAR PLAN (12-MONTH MATRIX) */}
      {activeTab === 'annual-plan' && (
        <div className="space-y-4">
          {/* Plan Feedback Banner */}
          {planFeedback && (
            <div className="no-print px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {planFeedback}
              </span>
              <button
                type="button"
                onClick={() => setPlanFeedback(null)}
                className="font-semibold opacity-70 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Planning Tools & Filter Strip */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Search + Monthly Task Counter */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    placeholder="Filter monthly tasks..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600 w-56"
                  />
                </div>
                <span className="text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-md px-2.5 py-1">
                  Inventory, Expiry &amp; Environmental/Fire ({allPlanRows.length} monthly tasks)
                </span>
              </div>

              {/* Bulk Annual Planning Helpers */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 bg-violet-50/70 border border-violet-200 rounded-md px-2 py-1">
                  <select
                    value={rotateStaffPerTask}
                    onChange={(e) => setRotateStaffPerTask(Number(e.target.value))}
                    aria-label="Staff per task for rotation"
                    className="text-xs font-medium bg-white border border-violet-200 rounded px-1.5 py-0.5 text-violet-900"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} staff/task
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAutoRotate}
                    disabled={activeStaffMembers.length === 0}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Auto-Rotate {selectedYear}
                  </button>
                </div>

                <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                  <select
                    value={copySourceMonth}
                    onChange={(e) => setCopySourceMonth(Number(e.target.value))}
                    aria-label="Source month to copy across year"
                    className="text-xs font-medium bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-700"
                  >
                    {FULL_MONTH_NAMES.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleCopyMonthAcrossYear}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy to All 12 Mo
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                Click any month cell below to assign <strong>1–4 staff</strong>. Only assigned staff
                can edit during that month; all other staff can view.
              </span>
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-400 inline-block" />
                  1–4 Assigned
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-50 border border-amber-300 inline-block" />
                  0 Assigned
                </span>
              </span>
            </div>
          </div>

          {/* Official Print Header for Annual Plan */}
          <div className="hidden print:block pb-3 border-b-2 border-slate-900">
            <h1 className="text-base font-bold text-slate-950">
              Ward 208 — Full Year Staff Assignment Plan ({selectedYear})
            </h1>
            <p className="text-xs text-slate-700">
              1–4 staff assigned per task per month. During each month, only assigned staff can
              perform/edit the task; all other staff have View-Only access.
            </p>
          </div>

          {/* 12-Month Full Year Plan Table */}
          <section className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[1080px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-700 border-r border-slate-200 min-w-[210px]">
                      Task / Inventory ({selectedYear})
                    </th>
                    {SHORT_MONTH_NAMES.map((mLabel, idx) => {
                      const monthNum = idx + 1;
                      const isCurrentCol =
                        selectedYear === currentYear && monthNum === currentMonth;
                      return (
                        <th
                          key={mLabel}
                          className={`px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider border-r border-slate-200/70 last:border-r-0 min-w-[82px] ${
                            isCurrentCol
                              ? 'bg-violet-600 text-white'
                              : 'text-slate-600'
                          }`}
                        >
                          <div>{mLabel}</div>
                          {isCurrentCol && (
                            <div className="text-[9px] font-medium text-violet-100 normal-case">
                              Active
                            </div>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlanRows.map((row) => (
                    <Fragment key={row.moduleKey}>
                      <tr className="hover:bg-slate-50/50">
                        <td className="sticky left-0 z-10 bg-white px-4 py-2.5 font-semibold text-slate-900 border-r border-slate-200">
                          <div className="truncate max-w-[200px]" title={row.label}>
                            {row.label}
                          </div>
                        </td>
                          {SHORT_MONTH_NAMES.map((mLabel, idx) => {
                            const monthNum = idx + 1;
                            const ids = getCellStaffIds(monthNum, row.moduleKey);
                            const isCurrentCol =
                              selectedYear === currentYear && monthNum === currentMonth;
                            const names = ids
                              .map((id) => staffById.get(id)?.name)
                              .filter(Boolean) as string[];

                            return (
                              <td
                                key={`${row.moduleKey}-${mLabel}`}
                                className={`p-1.5 align-top border-r border-slate-100 last:border-r-0 ${
                                  isCurrentCol ? 'bg-violet-50/50' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => openCellModal(row, monthNum)}
                                  title={`${row.label} — ${FULL_MONTH_NAMES[idx]} ${selectedYear}: ${
                                    names.length > 0 ? names.join(', ') : 'Unassigned (click to assign 1–4 staff)'
                                  }`}
                                  className={`w-full min-h-[54px] rounded-md border p-1.5 text-left transition-all cursor-pointer flex flex-col justify-between ${
                                    ids.length > 0
                                      ? isCurrentCol
                                        ? 'bg-emerald-50 border-emerald-300 hover:border-violet-500 hover:shadow-xs'
                                        : 'bg-emerald-50/45 border-emerald-200/80 hover:border-violet-400 hover:bg-emerald-50'
                                      : 'bg-amber-50/60 border-amber-200 hover:border-violet-400'
                                  }`}
                                >
                                  {names.length > 0 ? (
                                    <div className="space-y-0.5">
                                      {names.slice(0, 2).map((n) => (
                                        <div
                                          key={n}
                                          className="text-[10px] leading-tight font-medium text-slate-800 truncate"
                                        >
                                          {getShortStaffDisplay(n)}
                                        </div>
                                      ))}
                                      {names.length > 2 && (
                                        <div className="text-[10px] leading-tight font-semibold text-emerald-700">
                                          +{names.length - 2} more
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="text-[10px] font-medium text-amber-700">
                                      Assign
                                    </div>
                                  )}
                                  <div className="mt-1 flex items-center justify-between text-[9px] font-mono tabular-nums">
                                    <span
                                      className={
                                        ids.length > 0
                                          ? 'text-emerald-700 font-semibold'
                                          : 'text-amber-700 font-semibold'
                                      }
                                    >
                                      {ids.length}/{MAX_STAFF_PER_TASK}
                                    </span>
                                  </div>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: STAFF DIRECTORY */}
      {activeTab === 'staff' && (
        <div className="space-y-4">
          {resetSuccessNotice && (
            <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start justify-between gap-3 text-xs shadow-2xs">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="font-medium">{resetSuccessNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setResetSuccessNotice(null)}
                className="p-0.5 text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Pending Password Reset Requests Queue */}
          {pendingResetRequests.length > 0 && (
            <section className="bg-amber-50/75 border border-amber-300 rounded-xl shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-amber-100/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-800 shrink-0" />
                  <h3 className="text-sm font-semibold text-amber-950">
                    Pending Password Reset Requests ({pendingResetRequests.length})
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-amber-800">
                  Set a temporary password (min {MIN_PASSWORD_LENGTH} digits/chars) and share it with
                  the staff member.
                </span>
              </div>

              <div className="divide-y divide-amber-200/80">
                {pendingResetRequests.map((req) => {
                  const draftPwd = resetPwdDrafts[req.id] ?? '';
                  const draftErr = resetPwdErrors[req.id] ?? '';
                  const requestedDateLabel = (() => {
                    try {
                      return new Date(req.requestedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    } catch {
                      return req.requestedAt.slice(0, 16);
                    }
                  })();

                  return (
                    <div
                      key={req.id}
                      className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white/85"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {req.staffName}
                          </span>
                          <span className="text-[11px] font-mono text-teal-700">
                            {req.accountEmail}
                          </span>
                          <span className="text-[10px] font-medium text-amber-800 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded">
                            Requested {requestedDateLabel}
                          </span>
                        </div>
                        {req.note && (
                          <p className="text-[11px] text-slate-600">
                            Note: <span className="italic">{req.note}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftPwd}
                            onChange={(e) => {
                              setResetPwdDrafts((prev) => ({ ...prev, [req.id]: e.target.value }));
                              setResetPwdErrors((prev) => ({ ...prev, [req.id]: '' }));
                            }}
                            placeholder={`New password (${MIN_PASSWORD_LENGTH}+)`}
                            className="w-44 px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const code = generateSixDigitCode();
                              setResetPwdDrafts((prev) => ({ ...prev, [req.id]: code }));
                              setResetPwdErrors((prev) => ({ ...prev, [req.id]: '' }));
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer whitespace-nowrap"
                            title="Generate a random 6-digit temporary password"
                          >
                            <RefreshCw className="w-3 h-3" />
                            6-Digit
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleResolveReset(req.id, req.staffName, req.accountEmail)
                            }
                            className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Reset Password
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissPasswordReset(req.id)}
                            className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-medium cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                        {draftErr && (
                          <div className="text-[11px] font-medium text-rose-700">{draftErr}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Ward Staff Directory</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Add nurses or ward staff, manage their {HOSPITAL_ACCOUNT_DOMAIN} username &amp;
                password (min {MIN_PASSWORD_LENGTH} digits/chars), and include them in the Full Year
                Plan.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Staff Member
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Role / Title</th>
                  <th className="px-4 py-3 text-center">
                    {SHORT_MONTH_NAMES[currentMonth - 1]} {currentYear} Tasks
                  </th>
                  <th className="px-4 py-3 text-center">{selectedYear} Total Slots</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {accessControl.staffMembers.map((member) => {
                  const thisMonthCount = countStaffMonthTasks(member.id, currentYear, currentMonth);
                  const yearSlotsCount = countStaffYearSlots(member.id, selectedYear);
                  const confirming = confirmDeleteId === member.id;
                  const hasPendingReset = pendingResetStaffIds.has(member.id);

                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900">{member.name}</span>
                          {hasPendingReset && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                              Reset Requested
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-teal-700 font-mono">
                          {ensureHospitalAccountEmail(
                            member.email || '',
                            deriveHospitalLocalPart(member.name, 'staff')
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{member.roleTitle}</td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums font-semibold text-emerald-700">
                        {thisMonthCount} / {allPlanRows.length}
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums font-semibold text-violet-700">
                        {yearSlotsCount}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStaff(member.id, {
                              status: member.status === 'active' ? 'inactive' : 'active',
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                            member.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {member.status === 'active' ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditStaffModal(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200 cursor-pointer"
                            title="Edit staff details & password"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit / Password
                          </button>
                          {confirming ? (
                            <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-md px-1.5 py-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteStaff(member.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-[11px] font-semibold text-rose-700 hover:underline px-1 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[11px] text-slate-500 hover:text-slate-700 px-1 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(member.id)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                              title="Delete staff member"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      )}

      {/* TAB 3: ADMIN ACCOUNT & RULES */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Admin Account Credentials</h3>
                <p className="text-xs text-slate-500">
                  Admin starts signed out by default; enter these credentials to unlock full
                  control.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveAdminCredentials} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Display Name
                </label>
                <input
                  type="text"
                  required
                  value={adminDisplayName}
                  onChange={(e) => setAdminDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Account Name ({HOSPITAL_ACCOUNT_DOMAIN})
                </label>
                <div className="flex items-stretch rounded-md border border-slate-200 overflow-hidden focus-within:ring-2 focus-within:ring-violet-600 focus-within:border-violet-600">
                  <input
                    type="text"
                    required
                    value={adminUsernameLocal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAdminUsernameLocal(
                        val.includes('@') ? extractHospitalLocalPart(val) : val
                      );
                    }}
                    placeholder="admin"
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white focus:outline-none"
                  />
                  <span className="px-2.5 py-2 text-xs font-mono font-semibold text-violet-800 bg-violet-50 border-l border-slate-200 flex items-center select-none shrink-0">
                    {HOSPITAL_ACCOUNT_DOMAIN}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Password (min {MIN_PASSWORD_LENGTH} digits/chars)
                </label>
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={adminPassword}
                    onChange={(e) => {
                      setAdminPassword(e.target.value);
                      setAdminCredError('');
                    }}
                    className="w-full px-3 py-2 pr-10 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((v) => !v)}
                    aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showAdminPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {adminCredError && (
                  <p className="text-[11px] font-medium text-rose-700 mt-1">{adminCredError}</p>
                )}
              </div>

              <div className="pt-1 flex items-center justify-between gap-3">
                {credentialsSaved ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Admin credentials saved
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Default: <span className="font-mono">admin{HOSPITAL_ACCOUNT_DOMAIN} / admin123</span>
                  </span>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-md cursor-pointer"
                >
                  Save Credentials
                </button>
              </div>
            </form>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Monthly Access Control Rules
                </h3>
                <p className="text-xs text-slate-500">
                  Enforced automatically each calendar month based on the Full Year Plan.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-lg bg-violet-50/70 border border-violet-200">
                <div className="font-semibold text-violet-900">Admin (Full Control)</div>
                <ul className="mt-1.5 space-y-1 text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Plans the full 12-month roster (1–4 staff per task per month)
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Exclusive authority to add &amp; delete items, tasks, store rooms, and staff
                  </li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="font-semibold text-emerald-900">
                  Assigned Staff for Current Month (1–4 Staff)
                </div>
                <ul className="mt-1.5 space-y-1 text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Can perform the task, log checks, update counts/expiries, and print A4 reports
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Cannot add or delete items or tasks (Admin only)
                  </li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200">
                <div className="font-semibold text-sky-900">
                  Other Staff (Not Assigned This Month)
                </div>
                <p className="mt-1 text-slate-700">
                  Can open and view every Ward Operations and Inventory &amp; Expiry section and
                  print A4 sheets in <strong>View-Only</strong> mode; editing is locked until their
                  assigned month.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ASSIGN 1-4 STAFF TO TASK x MONTH MODAL */}
      {editingCell && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-violet-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] text-violet-100 font-medium uppercase tracking-wider">
                  {FULL_MONTH_NAMES[editingCell.month - 1]} {selectedYear}
                </div>
                <h3 className="text-base font-semibold truncate">{editingCell.label}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="p-1.5 rounded-md text-white/90 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-medium">
                  Select <strong>1–{MAX_STAFF_PER_TASK} staff</strong> allowed to edit this month:
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold px-2 py-0.5 rounded shrink-0 ${
                    draftCellStaffIds.length === 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {draftCellStaffIds.length} / {MAX_STAFF_PER_TASK}
                </span>
              </div>

              {activeStaffMembers.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Quick selection
                    {activeStaffMembers.length > MAX_STAFF_PER_TASK
                      ? ` (max ${MAX_STAFF_PER_TASK})`
                      : ''}
                  </span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSelectAllDraftStaff}
                      disabled={
                        draftCellStaffIds.length >=
                        Math.min(activeStaffMembers.length, MAX_STAFF_PER_TASK)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllDraftStaff}
                      disabled={draftCellStaffIds.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Clear All
                    </button>
                  </div>
                </div>
              )}

              {draftCellStaffIds.length === 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  Select at least 1 staff member so staff can perform this task in{' '}
                  {SHORT_MONTH_NAMES[editingCell.month - 1]}.
                </div>
              )}

              {draftCellStaffIds.length >= MAX_STAFF_PER_TASK && (
                <div className="p-2.5 rounded-lg bg-violet-50 border border-violet-200 text-[11px] text-violet-900">
                  Maximum of {MAX_STAFF_PER_TASK} staff reached for this task. Uncheck one to
                  replace.
                </div>
              )}

              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {activeStaffMembers.map((member) => {
                  const selected = draftCellStaffIds.includes(member.id);
                  const disabled = !selected && draftCellStaffIds.length >= MAX_STAFF_PER_TASK;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleDraftStaff(member.id)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                        selected
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950 cursor-pointer'
                          : disabled
                            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{member.name}</div>
                        <div className="text-[11px] opacity-75 truncate">{member.roleTitle}</div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
                {activeStaffMembers.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-4">
                    No active staff members. Add staff in the Staff Directory tab first.
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleApplyCellToAllMonths}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-md cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Apply to All 12 Months
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCell(null)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCell}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-md cursor-pointer"
                  >
                    Save {SHORT_MONTH_NAMES[editingCell.month - 1]}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT STAFF MODAL */}
      {staffModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-violet-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">
                  {editingStaffId ? 'Edit Staff Member' : 'Add Ward Staff Member'}
                </h3>
                <p className="text-xs text-violet-100 mt-0.5">
                  Staff can be assigned to 1–4 slots per task in the Full Year Plan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStaffModalOpen(false)}
                className="p-1.5 rounded-md text-white/90 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaffModal} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setFormName(nextName);
                    if (!emailManuallyEdited) {
                      setFormEmailLocal(deriveHospitalLocalPart(nextName, ''));
                    }
                  }}
                  placeholder="e.g., RN Mariam Al-Khalifa"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Role / Title
                </label>
                <input
                  type="text"
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  placeholder="e.g., Senior Staff Nurse"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Account Name ({HOSPITAL_ACCOUNT_DOMAIN}) *
                </label>
                <div className="flex items-stretch rounded-md border border-slate-200 overflow-hidden focus-within:ring-2 focus-within:ring-violet-600 focus-within:border-violet-600">
                  <input
                    type="text"
                    required
                    value={formEmailLocal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmailManuallyEdited(true);
                      setFormEmailLocal(
                        val.includes('@') ? extractHospitalLocalPart(val) : val
                      );
                    }}
                    placeholder="mariam.alkhalifa"
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white focus:outline-none"
                  />
                  <span className="px-2.5 py-2 text-xs font-mono font-semibold text-violet-800 bg-violet-50 border-l border-slate-200 flex items-center select-none shrink-0">
                    {HOSPITAL_ACCOUNT_DOMAIN}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Account Password (min {MIN_PASSWORD_LENGTH} digits/chars) *
                </label>
                <div className="relative">
                  <input
                    type={showStaffPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={formPassword}
                    onChange={(e) => {
                      setFormPassword(e.target.value);
                      setStaffFormError('');
                    }}
                    placeholder="At least 6 digits/characters"
                    className="w-full px-3 py-2 pr-10 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStaffPassword((v) => !v)}
                    aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showStaffPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {staffFormError ? (
                  <p className="text-[11px] font-medium text-rose-700 mt-1">{staffFormError}</p>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Staff use their username &amp; this password to sign in.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as 'active' | 'inactive')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-violet-600"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStaffModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-md cursor-pointer"
                >
                  {editingStaffId ? 'Save Changes' : 'Add Staff Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
