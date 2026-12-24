import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useMemo, useState } from 'react';
import {
  AdminStaffAssignmentsView,
  FULL_MONTH_NAMES,
  SHORT_MONTH_NAMES,
} from './components/AdminStaffAssignmentsView';
import { CrashCartView } from './components/CrashCartView';
import { DataReportModal } from './components/DataReportModal';
import { EnvironmentalRoundView } from './components/EnvironmentalRoundView';
import { InventoryModuleView } from './components/InventoryModuleView';
import { IvMedsModuleView } from './components/IvMedsModuleView';
import { MaintenanceFollowUpView } from './components/MaintenanceFollowUpView';
import { OverviewScheduleView } from './components/OverviewScheduleView';
import { OxygenCylinderView } from './components/OxygenCylinderView';
import { PharmacyFormsView } from './components/PharmacyFormsView';
import { RecordHistoryView } from './components/RecordHistoryView';
import { type NavSectionId, Sidebar } from './components/Sidebar';
import { StaffMyPlanView } from './components/StaffMyPlanView';
import {
  CORE_CATEGORIES,
  createInitialAccessControl,
  MAX_STAFF_PER_TASK,
} from './data/initialWardData';
import { createInitialIvMedsAuditMeta } from './data/ivMedsSeed';
import { useWardStore } from './hooks/useWardStore';
import { type PermissionLevel, TASK_MODULE_DEFINITIONS } from './types/auth';
import {
  daysBetween,
  formatShortDate,
  getCylinderPressureState,
  getExpiryStatus,
  getTaskDueState,
  getTodayIso,
  isItemAttentionNeeded,
} from './utils/dateUtils';
import { getNavTheme } from './utils/moduleTheme';
import {
  DEFAULT_STAFF_PASSWORD,
  deriveHospitalLocalPart,
  ensureHospitalAccountEmail,
  HOSPITAL_ACCOUNT_DOMAIN,
  isHospitalAccountEmail,
  isValidAccountPassword,
  MIN_PASSWORD_LENGTH,
} from './utils/hospitalAccount';

function capStaffPermission(level?: PermissionLevel): PermissionLevel {
  if (level === 'full' || level === 'edit') return 'edit';
  if (level === 'view') return 'view';
  return 'none';
}

export default function App() {
  const {
    data,
    setDefaultInspector,
    setWardName,
    completeTaskAndAdvance,
    reopenTask,
    addTask,
    deleteTask,
    addCustomCategory,
    addInventoryItem,
    addMultipleInventoryItems,
    updateInventoryItem,
    deleteInventoryItem,
    verifyInventoryItem,
    addEquipmentMaintenanceLog,
    updateEquipmentMaintenanceLog,
    deleteEquipmentMaintenanceLog,
    syncEquipmentToMaintenanceTickets,
    updateEnvironmentalCheck,
    addEnvironmentalCheck,
    setEnvironmentalResponse,
    setEnvironmentalGroupResponse,
    deleteEnvironmentalCheck,
    updateEnvironmentalRoundMeta,
    addMaintenanceTicket,
    updateMaintenanceTicketStatus,
    deleteMaintenanceTicket,
    logOxygenCylinderCheck,
    updateOxygenCylinder,
    addOxygenCylinder,
    deleteOxygenCylinder,
    updateCylinderSchedule,
    updateCylinderWeekDate,
    updateCylinderWeekStaff,
    copyCylinderWeek1StaffToAll,
    updateCylinderWeekRecord,
    updateCrashCart,
    updateCrashCartItemSlot,
    addCrashCart,
    updateCadForm,
    updateWeeklyStockForm,
    updatePharmacyRequestForm,
    addCustomRequestCatalogItem,
    deleteCustomRequestCatalogItem,
    setAutoSyncNearExpiry,
    resyncNearExpiry,
    updateTransferBagMeta,
    updateIvMedsAuditMeta,
    updateSectionMeta,
    resyncIvMedsFromForms,
    addStoreRoom,
    renameStoreRoom,
    deleteStoreRoom,
    populateStoreRoomWithCatalog,
    copyStoreRoomItems,
    switchActiveProfile,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    updateAdminCredentials,
    requestPasswordReset,
    resolvePasswordResetRequest,
    dismissPasswordResetRequest,
    setAnnualTaskStaff,
    copyAnnualTaskAcrossYear,
    copyAnnualMonthToAllMonths,
    autoRotateAnnualPlan,
    saveMonthlySnapshot,
    runSixMonthRetentionCleanup,
    deleteMonthlySnapshot,
    importBackupData,
    markBackupDone,
    resetToInitialData,
    syncFromStorage,
  } = useWardStore();

  const today = getTodayIso();
  const currentYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const currentMonth = Number(today.slice(5, 7)) || new Date().getMonth() + 1;
  const currentMonthLabel = `${SHORT_MONTH_NAMES[currentMonth - 1]} ${currentYear}`;
  const [activeNav, setActiveNav] = useState<NavSectionId>('my-tasks');
  const [equipmentTabOnOpen, setEquipmentTabOnOpen] = useState<'inventory' | 'maintenance'>(
    'inventory'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [annualPlanViewerOpen, setAnnualPlanViewerOpen] = useState(false);

  const [showNewCategoryModal, setShowNewCategoryModal] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Account Sign-In, Password Reset Request & Switch User Modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [authViewMode, setAuthViewMode] = useState<'signin' | 'reset'>('signin');
  const [modalSwitchMode, setModalSwitchMode] = useState<'signin' | 'reset'>('signin');
  const [adminFocusStaffSignal, setAdminFocusStaffSignal] = useState(0);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Forgot / Request Password Reset form state
  const [resetEmail, setResetEmail] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Signed-in User (Admin or Staff) self-service Change Password state
  const [currentAccountPassword, setCurrentAccountPassword] = useState('');
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [confirmAccountPassword, setConfirmAccountPassword] = useState('');
  const [showAccountPassword, setShowAccountPassword] = useState(false);
  const [accountPwdError, setAccountPwdError] = useState('');
  const [accountPwdSaved, setAccountPwdSaved] = useState(false);

  const allCategories = useMemo(
    () => [...CORE_CATEGORIES, ...data.customCategories],
    [data.customCategories]
  );

  // Resolve Admin / Staff Access Control
  const accessControl = useMemo(
    () => data.accessControl || createInitialAccessControl(),
    [data.accessControl]
  );

  const isAdmin = accessControl.activeProfileId === 'admin';
  const activeStaff = useMemo(() => {
    if (isAdmin) return null;
    return (
      accessControl.staffMembers.find(
        (s) => s.id === accessControl.activeProfileId && s.status === 'active'
      ) || null
    );
  }, [accessControl, isAdmin]);

  const effectiveInspector = activeStaff ? activeStaff.name : data.defaultInspector;

  const activeStaffIdSet = useMemo(
    () => new Set(accessControl.staffMembers.filter((s) => s.status === 'active').map((s) => s.id)),
    [accessControl.staffMembers]
  );

  // Returns the 1–4 active staff IDs assigned to a module for the current calendar month
  const getCurrentMonthAssignedIds = (moduleKey: string): string[] => {
    const rawIds = accessControl.annualPlan?.[currentYear]?.[currentMonth]?.[moduleKey] || [];
    return rawIds.filter((id) => activeStaffIdSet.has(id)).slice(0, MAX_STAFF_PER_TASK);
  };

  // Monthly rule:
  // - Ward Operations tasks (schedule, crash-cart, pharmacy-forms, oxygen, maintenance, history):
  //   no staff assignment needed — any active staff can edit/log; Admin holds full Add/Delete.
  // - Monthly Assigned tasks (Inventory & Expiry + Environmental & Fire):
  //   only the 1–4 staff assigned for the current calendar month can edit; all other staff have View-Only access.
  const isMonthlyAssignedNav = (nav: NavSectionId | null): boolean => {
    if (!nav) return false;
    return nav === 'environmental' || nav.startsWith('inv:');
  };

  const getTaskPermission = (taskKey: string): PermissionLevel => {
    if (isAdmin) return 'full';
    if (!activeStaff) return 'view';
    if (taskKey === 'schedule') return 'view';
    if (taskKey === 'environmental') {
      const assigned = getCurrentMonthAssignedIds('environmental');
      return assigned.includes(activeStaff.id) ? 'edit' : 'view';
    }
    return 'edit';
  };

  const getInventoryPermission = (catId: string): PermissionLevel => {
    if (isAdmin) return 'full';
    if (!activeStaff) return 'view';
    const assigned = getCurrentMonthAssignedIds(`inv:${catId}`);
    return assigned.includes(activeStaff.id) ? 'edit' : 'view';
  };

  // All Ward Operations and Inventory & Expiry sections are viewable by every staff member
  const allowedTaskIds = useMemo(() => {
    return new Set<string>(TASK_MODULE_DEFINITIONS.map((d) => d.id));
  }, []);

  const allowedInventoryIds = useMemo(() => {
    return new Set<string>(allCategories.map((c) => c.id));
  }, [allCategories]);

  // Set of monthly-assigned keys (Inventory & Expiry + Environmental & Fire) the active staff can EDIT this month
  const editableModuleKeys = useMemo(() => {
    const set = new Set<string>();
    if (isAdmin || !activeStaff) return set;
    if (getCurrentMonthAssignedIds('environmental').includes(activeStaff.id)) {
      set.add('environmental');
    }
    for (const cat of allCategories) {
      const key = `inv:${cat.id}`;
      if (getCurrentMonthAssignedIds(key).includes(activeStaff.id)) {
        set.add(key);
      }
    }
    return set;
  }, [isAdmin, activeStaff, accessControl.annualPlan, currentYear, currentMonth, allCategories, activeStaffIdSet]);

  // Ensure activeNav is always permitted for the active user (admin-staff is Admin-only; my-tasks is Staff-only)
  const effectiveActiveNav = useMemo<NavSectionId | null>(() => {
    if (isAdmin) {
      return activeNav === 'my-tasks' ? 'schedule' : activeNav;
    }
    if (activeNav === 'admin-staff') {
      return activeStaff ? 'my-tasks' : 'schedule';
    }
    if (activeNav === 'my-tasks' && !activeStaff) {
      return 'schedule';
    }
    return activeNav;
  }, [isAdmin, activeNav, activeStaff]);

  // Live operational counters for sidebar and overview strip
  const metrics = useMemo(() => {
    const overdueTaskCount = data.tasks.filter((t) => {
      const due = getTaskDueState(t, today);
      return (due.state === 'overdue' || due.state === 'follow-up') && t.status !== 'completed';
    }).length;

    let expiredCount = 0;
    let expiringCount = 0;
    const categoryAlertCounts: Record<string, number> = {};

    for (const item of data.inventory) {
      const exp = getExpiryStatus(item.expiryDate, today);
      if (exp.state === 'expired') expiredCount += 1;
      else if (exp.state === 'expiring-soon') expiringCount += 1;

      if (isItemAttentionNeeded(item, today)) {
        categoryAlertCounts[item.categoryId] = (categoryAlertCounts[item.categoryId] || 0) + 1;
      }
    }

    const envAlertCount = data.environmentalChecks.filter(
      (c) => c.result === 'action-needed'
    ).length;

    const oxygenAlertCount = data.oxygenCylinders.filter((c) => {
      const p = getCylinderPressureState(c);
      const due = daysBetween(c.lastCheckedDate, today) >= 7;
      return p.state === 'critical' || !c.valveAndLeakCheck || !c.securedInRack || due;
    }).length;

    const criticalOxygenCount = data.oxygenCylinders.filter(
      (c) => getCylinderPressureState(c).state === 'critical'
    ).length;

    const openTicketCount = data.maintenanceTickets.filter((t) => t.status !== 'Resolved').length;

    return {
      overdueTaskCount,
      expiredCount,
      expiringCount,
      categoryAlertCounts,
      envAlertCount,
      oxygenAlertCount,
      criticalOxygenCount,
      openTicketCount,
    };
  }, [data, today]);

  const activeCategory = useMemo(() => {
    if (!effectiveActiveNav || !effectiveActiveNav.startsWith('inv:')) return null;
    const catId = effectiveActiveNav.slice(4);
    return allCategories.find((c) => c.id === catId) || null;
  }, [effectiveActiveNav, allCategories]);

  const breadcrumbTitle = useMemo(() => {
    if (effectiveActiveNav === 'my-tasks') return 'My Monthly & Yearly Plan';
    if (effectiveActiveNav === 'admin-staff') return 'Admin & Staff Assignments';
    if (effectiveActiveNav === 'schedule') return 'Weekly & Monthly Schedule';
    if (effectiveActiveNav === 'crash-cart') return 'Crash Cart Weekly Check (Appendix 2)';
    if (effectiveActiveNav === 'pharmacy-forms') return 'Pharmacy Printable Forms';
    if (effectiveActiveNav === 'environmental') return 'Environmental Round & Fire Safety';
    if (effectiveActiveNav === 'oxygen') return 'Weekly Oxygen Cylinders Tool';
    if (effectiveActiveNav === 'maintenance') return 'Maintenance Follow-Up';
    if (effectiveActiveNav === 'history') return 'Record History (6 Months)';
    if (activeCategory) return activeCategory.label;
    return 'Assigned Ward Tasks';
  }, [effectiveActiveNav, activeCategory]);

  // Staff members (1-4) assigned to the active monthly task (Inventory & Expiry + Environmental & Fire)
  const currentModuleAssignedStaff = useMemo(() => {
    if (!isMonthlyAssignedNav(effectiveActiveNav) || !effectiveActiveNav) return [];
    const assignedIds = getCurrentMonthAssignedIds(effectiveActiveNav);
    return assignedIds
      .map((id) => accessControl.staffMembers.find((s) => s.id === id && s.status === 'active'))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
  }, [effectiveActiveNav, accessControl.staffMembers, accessControl.annualPlan, currentYear, currentMonth, activeStaffIdSet]);

  const currentModuleStaffPermission: PermissionLevel = useMemo(() => {
    if (isAdmin) return 'full';
    if (!effectiveActiveNav || effectiveActiveNav === 'admin-staff') return 'view';
    if (effectiveActiveNav.startsWith('inv:')) {
      return getInventoryPermission(effectiveActiveNav.slice(4));
    }
    return getTaskPermission(effectiveActiveNav);
  }, [isAdmin, effectiveActiveNav, activeStaff, accessControl.annualPlan, currentYear, currentMonth, activeStaffIdSet]);

  const handleSelectNav = (nav: NavSectionId) => {
    setEquipmentTabOnOpen('inventory');
    setActiveNav(nav);
    setMobileMenuOpen(false);
  };

  const handleCreateCustomCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newCatLabel.trim()) return;
    const createdId = addCustomCategory(newCatLabel.trim(), newCatDesc.trim());
    setNewCatLabel('');
    setNewCatDesc('');
    setShowNewCategoryModal(false);
    setActiveNav(`inv:${createdId}`);
  };

  const openProfileSwitcher = () => {
    syncFromStorage();
    setLoginUsername('');
    setLoginPassword('');
    setShowLoginPassword(false);
    setLoginError('');
    setModalSwitchMode('signin');
    setResetEmail('');
    setResetNote('');
    setResetFeedback(null);
    setCurrentAccountPassword('');
    setNewAccountPassword('');
    setConfirmAccountPassword('');
    setShowAccountPassword(false);
    setAccountPwdError('');
    setAccountPwdSaved(false);
    setProfileModalOpen(true);
  };

  const handleOpenResetMode = () => {
    setResetEmail(loginUsername.trim());
    setResetNote('');
    setResetFeedback(null);
    setLoginError('');
    setAuthViewMode('reset');
  };

  const handleSubmitResetRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const res = requestPasswordReset(resetEmail, resetNote);
    setResetFeedback(res);
    if (res.ok) {
      setResetNote('');
    }
  };

  const handleCredentialsSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const enteredUser = loginUsername.trim().toLowerCase();
    const enteredPassword = loginPassword;

    if (!isHospitalAccountEmail(enteredUser)) {
      setLoginError(`Account username must end with ${HOSPITAL_ACCOUNT_DOMAIN}.`);
      return;
    }

    if (!isValidAccountPassword(enteredPassword)) {
      setLoginError(`Password must be at least ${MIN_PASSWORD_LENGTH} digits/characters.`);
      return;
    }

    const latestAccessControl = syncFromStorage().accessControl || createInitialAccessControl();

    const expectedAdminUser = ensureHospitalAccountEmail(
      latestAccessControl.adminUsername,
      'admin'
    );
    if (enteredUser === expectedAdminUser) {
      if (enteredPassword === latestAccessControl.adminPassword) {
        switchActiveProfile('admin');
        setActiveNav('schedule');
        setLoginUsername('');
        setLoginPassword('');
        setShowLoginPassword(false);
        setLoginError('');
        setAuthViewMode('signin');
        setModalSwitchMode('signin');
        setProfileModalOpen(false);
        return;
      }
      setLoginError('Invalid username or password.');
      return;
    }

    const matchedStaff = latestAccessControl.staffMembers.find(
      (member) =>
        ensureHospitalAccountEmail(
          member.email || '',
          deriveHospitalLocalPart(member.name, 'staff')
        ) === enteredUser
    );

    if (matchedStaff) {
      if (matchedStaff.status !== 'active') {
        setLoginError('This staff account is inactive. Please contact Ward Admin.');
        return;
      }
      const expectedStaffPassword =
        matchedStaff.password && isValidAccountPassword(matchedStaff.password)
          ? matchedStaff.password
          : DEFAULT_STAFF_PASSWORD;
      if (enteredPassword === expectedStaffPassword) {
        switchActiveProfile(matchedStaff.id);
        setActiveNav('my-tasks');
        setLoginUsername('');
        setLoginPassword('');
        setShowLoginPassword(false);
        setLoginError('');
        setAuthViewMode('signin');
        setModalSwitchMode('signin');
        setProfileModalOpen(false);
        return;
      }
      setLoginError('Invalid username or password.');
      return;
    }

    setLoginError('Invalid username or password.');
  };

  const handleAccountChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setAccountPwdError('');
    setAccountPwdSaved(false);

    const latestAccessControl = syncFromStorage().accessControl || createInitialAccessControl();
    const latestStaff = activeStaff
      ? latestAccessControl.staffMembers.find((s) => s.id === activeStaff.id) || activeStaff
      : null;

    const expectedCurrentPassword = isAdmin
      ? latestAccessControl.adminPassword
      : latestStaff?.password && isValidAccountPassword(latestStaff.password)
        ? latestStaff.password
        : DEFAULT_STAFF_PASSWORD;

    if (currentAccountPassword !== expectedCurrentPassword) {
      setAccountPwdError('Current password is incorrect.');
      return;
    }

    if (!isValidAccountPassword(newAccountPassword)) {
      setAccountPwdError(`New password must be at least ${MIN_PASSWORD_LENGTH} digits/characters.`);
      return;
    }

    if (newAccountPassword !== confirmAccountPassword) {
      setAccountPwdError('New passwords do not match.');
      return;
    }

    if (newAccountPassword.trim() === expectedCurrentPassword) {
      setAccountPwdError('Please choose a new password different from your current password.');
      return;
    }

    if (isAdmin) {
      updateAdminCredentials({ adminPassword: newAccountPassword.trim() });
    } else if (activeStaff) {
      updateStaffMember(activeStaff.id, { password: newAccountPassword.trim() });
    }

    setCurrentAccountPassword('');
    setNewAccountPassword('');
    setConfirmAccountPassword('');
    setShowAccountPassword(false);
    setAccountPwdSaved(true);
  };

  const handleSignOut = () => {
    switchActiveProfile('');
    setActiveNav('my-tasks');
    setReportModalOpen(false);
    setAnnualPlanViewerOpen(false);
    setProfileModalOpen(false);
    setAuthViewMode('signin');
    setModalSwitchMode('signin');
    setLoginUsername('');
    setLoginPassword('');
    setShowLoginPassword(false);
    setLoginError('');
    setResetEmail('');
    setResetNote('');
    setResetFeedback(null);
    setCurrentAccountPassword('');
    setNewAccountPassword('');
    setConfirmAccountPassword('');
    setAccountPwdError('');
    setAccountPwdSaved(false);
  };

  const activeTheme = useMemo(
    () => getNavTheme(effectiveActiveNav || 'schedule'),
    [effectiveActiveNav]
  );

  const activeStaffCount = accessControl.staffMembers.filter((s) => s.status === 'active').length;
  const pendingResetRequests = useMemo(
    () => (accessControl.passwordResetRequests || []).filter((r) => r.status === 'pending'),
    [accessControl.passwordResetRequests]
  );

  if (!isAdmin && !activeStaff) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen flex flex-col bg-gradient-to-br from-teal-50/80 via-slate-50 to-sky-50/80 text-slate-900">
          <div className="h-[3px] w-full bg-gradient-to-r from-teal-500 via-sky-500 via-indigo-500 via-amber-500 to-rose-500" />
          <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-2xl shadow-xl overflow-hidden">
              <div className="px-6 py-5 bg-gradient-to-r from-teal-600 via-cyan-600 to-indigo-600 text-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-lg font-semibold leading-tight">WardCare Schedule</h1>
                    <p className="text-xs text-cyan-100 mt-0.5 truncate">
                      {data.wardName} · Ward 208
                    </p>
                  </div>
                </div>
              </div>

              {authViewMode === 'signin' ? (
                <form onSubmit={handleCredentialsSignIn} className="p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Sign In</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enter your hospital username ({HOSPITAL_ACCOUNT_DOMAIN}) and password to
                      access your workspace.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="signin-username"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Username ({HOSPITAL_ACCOUNT_DOMAIN})
                    </label>
                    <input
                      id="signin-username"
                      type="text"
                      required
                      autoFocus
                      autoComplete="username"
                      value={loginUsername}
                      onChange={(e) => {
                        setLoginUsername(e.target.value);
                        setLoginError('');
                      }}
                      placeholder={`username${HOSPITAL_ACCOUNT_DOMAIN}`}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="signin-password"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Password (min {MIN_PASSWORD_LENGTH} digits/chars)
                      </label>
                      <button
                        type="button"
                        onClick={handleOpenResetMode}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="signin-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        minLength={MIN_PASSWORD_LENGTH}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => {
                          setLoginPassword(e.target.value);
                          setLoginError('');
                        }}
                        placeholder={`Enter password (${MIN_PASSWORD_LENGTH}+ characters)`}
                        className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                      {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    Sign In
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={handleOpenResetMode}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-teal-700 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Request a Password Reset from Ward Admin
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      All Admin and Staff users must sign in with their assigned account
                      credentials. Sessions automatically sign out when the app window is closed.
                    </span>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmitResetRequest} className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Request Password Reset
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Enter your {HOSPITAL_ACCOUNT_DOMAIN} username to notify Ward Admin to reset
                        your password.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reset-username"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Your Username ({HOSPITAL_ACCOUNT_DOMAIN})
                    </label>
                    <input
                      id="reset-username"
                      type="text"
                      required
                      autoFocus
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        setResetFeedback(null);
                      }}
                      placeholder={`username${HOSPITAL_ACCOUNT_DOMAIN}`}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reset-note"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Optional Note (Shift / Contact Ext.)
                    </label>
                    <input
                      id="reset-note"
                      type="text"
                      maxLength={120}
                      value={resetNote}
                      onChange={(e) => setResetNote(e.target.value)}
                      placeholder="e.g., Morning shift CCU, ext. 2081"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  {resetFeedback && (
                    <div
                      className={`px-3 py-2.5 rounded-lg border text-xs font-medium ${
                        resetFeedback.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {resetFeedback.message}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      Send Reset Request
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthViewMode('signin');
                        setResetFeedback(null);
                      }}
                      className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          <footer className="border-t border-slate-200/80 bg-white/75 backdrop-blur-sm px-6 py-3">
            <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                &copy; {new Date().getFullYear()}{' '}
                <span className="font-semibold text-slate-700">Ward 208</span>. All rights reserved.
              </span>
              <span className="text-[11px] text-slate-400">WardCare Schedule</span>
            </div>
          </footer>
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-module-theme={activeTheme.key}
        className={`app-shell-root min-h-screen flex ${activeTheme.canvasGradient} text-slate-900 transition-colors duration-300`}
      >
        {/* Desktop Sidebar */}
        <div className="no-print hidden lg:block shrink-0">
          <Sidebar
            activeNav={effectiveActiveNav || 'schedule'}
            onSelectNav={handleSelectNav}
            wardName={data.wardName}
            categories={allCategories}
            overdueTaskCount={metrics.overdueTaskCount}
            crashCartCount={data.crashCarts.length}
            categoryAlertCounts={metrics.categoryAlertCounts}
            envAlertCount={metrics.envAlertCount}
            oxygenAlertCount={metrics.oxygenAlertCount}
            openTicketCount={metrics.openTicketCount}
            historyMonthCount={data.monthlyHistory?.length || 0}
            onOpenNewCategory={() => {
              if (isAdmin) setShowNewCategoryModal(true);
            }}
            isAdmin={isAdmin}
            allowedTaskIds={allowedTaskIds}
            allowedInventoryIds={allowedInventoryIds}
            editableModuleKeys={editableModuleKeys}
            staffCount={activeStaffCount}
            pendingResetCount={pendingResetRequests.length}
            activeStaffName={activeStaff?.name}
            myCurrentMonthTaskCount={editableModuleKeys.size}
          />
        </div>

        {/* Mobile / Narrow Window Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex">
              <Sidebar
                activeNav={effectiveActiveNav || 'schedule'}
                onSelectNav={handleSelectNav}
                wardName={data.wardName}
                categories={allCategories}
                overdueTaskCount={metrics.overdueTaskCount}
                crashCartCount={data.crashCarts.length}
                categoryAlertCounts={metrics.categoryAlertCounts}
                envAlertCount={metrics.envAlertCount}
                oxygenAlertCount={metrics.oxygenAlertCount}
                openTicketCount={metrics.openTicketCount}
                historyMonthCount={data.monthlyHistory?.length || 0}
                onOpenNewCategory={() => {
                  setMobileMenuOpen(false);
                  if (isAdmin) setShowNewCategoryModal(true);
                }}
                isAdmin={isAdmin}
                allowedTaskIds={allowedTaskIds}
                allowedInventoryIds={allowedInventoryIds}
                editableModuleKeys={editableModuleKeys}
                staffCount={activeStaffCount}
                pendingResetCount={pendingResetRequests.length}
                activeStaffName={activeStaff?.name}
                myCurrentMonthTaskCount={editableModuleKeys.size}
              />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="m-3 p-2 h-9 w-9 bg-white rounded-md text-slate-700 shadow"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="app-shell-main-wrap flex-1 min-w-0 flex flex-col">
          {/* Top Header Bar */}
          <header
            className={`no-print border-b sticky top-0 z-30 backdrop-blur ${activeTheme.headerTint}`}
          >
            <div className="h-[3px] w-full bg-gradient-to-r from-teal-500 via-sky-500 via-indigo-500 via-amber-500 to-rose-500" />
            <div className="h-14 px-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  aria-label="Open navigation"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-white/80"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-2 text-sm min-w-0">
                  <span
                    className={`font-medium whitespace-nowrap hidden sm:inline ${activeTheme.accentText}`}
                  >
                    {effectiveActiveNav === 'my-tasks'
                      ? 'My Workspace'
                      : effectiveActiveNav === 'admin-staff'
                        ? 'Administration'
                        : isMonthlyAssignedNav(effectiveActiveNav)
                          ? 'Inventory & Expiry'
                          : 'Ward Operations'}
                  </span>
                  <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                    /
                  </span>
                  <h1 className="font-semibold text-slate-900 truncate">
                    {breadcrumbTitle}{' '}
                    <span className="font-medium text-slate-600">(Ward 208)</span>
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`hidden xl:inline font-mono tabular-nums text-xs font-medium whitespace-nowrap ${activeTheme.accentText}`}
                >
                  {formatShortDate(today)}
                </span>

                {/* Active Profile / Account Menu */}
                <button
                  type="button"
                  onClick={openProfileSwitcher}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isAdmin
                      ? 'bg-violet-50/90 border-violet-200 text-violet-900 hover:bg-violet-100'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                  title="Account settings, switch user, or sign out"
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  )}
                  <span className="max-w-[230px] truncate font-mono font-semibold">
                    {isAdmin
                      ? ensureHospitalAccountEmail(accessControl.adminUsername, 'admin')
                      : ensureHospitalAccountEmail(
                          activeStaff?.email || '',
                          deriveHospitalLocalPart(activeStaff?.name || '', 'staff')
                        )}
                  </span>
                  <span
                    className={`hidden sm:inline text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                      isAdmin ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isAdmin ? 'Admin' : 'Staff'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${activeTheme.primaryBtn}`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Reports &amp; Backup
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Active View Content */}
          <main className="flex-1 p-6 max-w-[1380px] w-full mx-auto">
            {/* Admin Alert Strip for Pending Password Reset Requests */}
            {isAdmin && pendingResetRequests.length > 0 && effectiveActiveNav !== 'admin-staff' && (
              <div className="no-print mb-4 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <KeyRound className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    <strong>
                      {pendingResetRequests.length} Pending Password Reset Request
                      {pendingResetRequests.length > 1 ? 's' : ''}:
                    </strong>{' '}
                    {pendingResetRequests
                      .slice(0, 3)
                      .map((r) => r.staffName)
                      .join(', ')}
                    {pendingResetRequests.length > 3
                      ? ` +${pendingResetRequests.length - 3} more`
                      : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('admin-staff');
                    setAdminFocusStaffSignal((prev) => prev + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Review Requests
                </button>
              </div>
            )}

            {/* Slim Assigned Staff Strip for Monthly Tasks (Inventory & Expiry + Environmental & Fire) */}
            {isMonthlyAssignedNav(effectiveActiveNav) && (
              <div className="no-print mb-4 px-3.5 py-2 rounded-lg bg-white/90 border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 shrink-0">
                    <Users className="w-3.5 h-3.5 text-violet-600" />
                    Assigned ({currentMonthLabel}):
                  </span>
                  {currentModuleAssignedStaff.length > 0 ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {currentModuleAssignedStaff.map((member) => {
                        const isMe = activeStaff?.id === member.id;
                        return (
                          <span
                            key={member.id}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium ${
                              isMe
                                ? 'bg-emerald-600 text-white border-emerald-600 font-semibold'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            <span>{member.name}</span>
                            {isMe && <span className="text-[10px] opacity-90">(You)</span>}
                          </span>
                        );
                      })}
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        {currentModuleAssignedStaff.length}/{MAX_STAFF_PER_TASK}
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-500">
                      No staff assigned for {currentMonthLabel} (Admin only)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setActiveNav('admin-staff')}
                      className="inline-flex items-center gap-1 text-violet-700 hover:text-violet-900 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Edit Full Year Plan
                    </button>
                  ) : (
                    <>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${
                          currentModuleStaffPermission === 'edit'
                            ? 'text-emerald-800'
                            : 'text-sky-800'
                        }`}
                      >
                        {currentModuleStaffPermission === 'edit' ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Assigned to you this month · Can Do / Edit
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-sky-600" />
                            View Only this month · Assigned staff only can edit
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnnualPlanViewerOpen(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                      >
                        <Calendar className="w-3 h-3" />
                        {currentYear} Plan
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {effectiveActiveNav === 'my-tasks' && !isAdmin && activeStaff && (
              <StaffMyPlanView
                staff={activeStaff}
                accessControl={accessControl}
                categories={allCategories}
                categoryAlertCounts={metrics.categoryAlertCounts}
                envAlertCount={metrics.envAlertCount}
                onNavigate={handleSelectNav}
                onOpenChangePassword={openProfileSwitcher}
              />
            )}

            {effectiveActiveNav === 'admin-staff' && isAdmin && (
              <AdminStaffAssignmentsView
                accessControl={accessControl}
                categories={allCategories}
                onAddStaff={addStaffMember}
                onUpdateStaff={updateStaffMember}
                onDeleteStaff={deleteStaffMember}
                onSetAnnualTaskStaff={setAnnualTaskStaff}
                onCopyAnnualTaskAcrossYear={copyAnnualTaskAcrossYear}
                onCopyAnnualMonthToAllMonths={copyAnnualMonthToAllMonths}
                onAutoRotateAnnualPlan={autoRotateAnnualPlan}
                onUpdateAdminCredentials={updateAdminCredentials}
                onResolvePasswordReset={resolvePasswordResetRequest}
                onDismissPasswordReset={dismissPasswordResetRequest}
                focusStaffTabSignal={adminFocusStaffSignal}
                onSignOutAdmin={handleSignOut}
              />
            )}

            {effectiveActiveNav === 'schedule' && (
              <OverviewScheduleView
                tasks={data.tasks}
                defaultInspector={effectiveInspector}
                expiringCount={metrics.expiringCount}
                expiredCount={metrics.expiredCount}
                openTicketsCount={metrics.openTicketCount}
                criticalOxygenCount={metrics.criticalOxygenCount}
                permission={getTaskPermission('schedule')}
                canNavigateBloodTrolley={isAdmin || allowedInventoryIds.has('blood-trolley')}
                canNavigateOxygen={isAdmin || allowedTaskIds.has('oxygen')}
                canNavigateMaintenance={isAdmin || allowedTaskIds.has('maintenance')}
                onCompleteTask={completeTaskAndAdvance}
                onReopenTask={reopenTask}
                onAddTask={addTask}
                onDeleteTask={deleteTask}
                onNavigate={handleSelectNav}
              />
            )}

            {effectiveActiveNav === 'crash-cart' && (
              <CrashCartView
                carts={data.crashCarts}
                defaultInspector={effectiveInspector}
                permission={getTaskPermission('crash-cart')}
                onUpdateCart={updateCrashCart}
                onUpdateSlot={updateCrashCartItemSlot}
                onAddCart={addCrashCart}
              />
            )}

            {effectiveActiveNav === 'pharmacy-forms' && (
              <PharmacyFormsView
                forms={data.pharmacyForms}
                crashCarts={data.crashCarts}
                inventory={data.inventory}
                wardName={data.wardName}
                defaultInspector={effectiveInspector}
                permission={getTaskPermission('pharmacy-forms')}
                onUpdateCad={updateCadForm}
                onUpdateWeeklyForm={updateWeeklyStockForm}
                onUpdateRequestForm={updatePharmacyRequestForm}
                onAddRequestCatalogItem={addCustomRequestCatalogItem}
                onDeleteRequestCatalogItem={deleteCustomRequestCatalogItem}
                onToggleAutoSyncNearExpiry={setAutoSyncNearExpiry}
                onResyncNearExpiry={resyncNearExpiry}
              />
            )}

            {activeCategory && activeCategory.id === 'iv-meds' && (
              <IvMedsModuleView
                key={activeCategory.id}
                category={activeCategory}
                items={data.inventory}
                auditMeta={data.ivMedsAuditMeta || createInitialIvMedsAuditMeta(today)}
                monthlyTask={data.tasks.find((t) => t.id === 'tsk-08')}
                wardName={data.wardName}
                defaultInspector={effectiveInspector}
                permission={getInventoryPermission('iv-meds')}
                onAddItem={addInventoryItem}
                onUpdateItem={updateInventoryItem}
                onDeleteItem={deleteInventoryItem}
                onVerifyItem={verifyInventoryItem}
                onUpdateAuditMeta={updateIvMedsAuditMeta}
                onResyncFromForms={resyncIvMedsFromForms}
                onCompleteMonthlyTask={completeTaskAndAdvance}
              />
            )}

            {activeCategory && activeCategory.id !== 'iv-meds' && (
              <InventoryModuleView
                key={`${activeCategory.id}-${equipmentTabOnOpen}`}
                category={activeCategory}
                items={data.inventory}
                wardName={data.wardName}
                defaultInspector={effectiveInspector}
                permission={getInventoryPermission(activeCategory.id)}
                transferBagMeta={data.transferBagMeta}
                onUpdateTransferBagMeta={updateTransferBagMeta}
                sectionMeta={data.sectionMeta?.[activeCategory.id]}
                onUpdateSectionMeta={(patch) => updateSectionMeta(activeCategory.id, patch)}
                storeRooms={data.storeRooms}
                onAddStoreRoom={addStoreRoom}
                onRenameStoreRoom={renameStoreRoom}
                onDeleteStoreRoom={deleteStoreRoom}
                onPopulateStoreRoom={populateStoreRoomWithCatalog}
                onCopyStoreRoomItems={copyStoreRoomItems}
                onAddItem={addInventoryItem}
                onAddMultipleItems={addMultipleInventoryItems}
                onUpdateItem={updateInventoryItem}
                onDeleteItem={deleteInventoryItem}
                onVerifyItem={verifyInventoryItem}
                equipmentMaintenanceLogs={data.equipmentMaintenanceLogs}
                onAddEquipmentMaintenanceLog={addEquipmentMaintenanceLog}
                onUpdateEquipmentMaintenanceLog={updateEquipmentMaintenanceLog}
                onDeleteEquipmentMaintenanceLog={deleteEquipmentMaintenanceLog}
                initialEquipmentTab={
                  activeCategory.id === 'equipment' ? equipmentTabOnOpen : 'inventory'
                }
              />
            )}

            {effectiveActiveNav === 'environmental' && (
              <EnvironmentalRoundView
                checks={data.environmentalChecks}
                maintenanceTickets={data.maintenanceTickets}
                defaultInspector={effectiveInspector}
                roundMeta={data.environmentalRoundMeta}
                permission={getTaskPermission('environmental')}
                onUpdateRoundMeta={updateEnvironmentalRoundMeta}
                onSetResponse={setEnvironmentalResponse}
                onSetGroupResponse={setEnvironmentalGroupResponse}
                onUpdateCheck={updateEnvironmentalCheck}
                onAddCheck={addEnvironmentalCheck}
                onDeleteCheck={deleteEnvironmentalCheck}
                onOpenMaintenance={() => {
                  if (isAdmin || allowedTaskIds.has('maintenance')) {
                    setActiveNav('maintenance');
                  }
                }}
              />
            )}

            {effectiveActiveNav === 'oxygen' && (
              <OxygenCylinderView
                cylinders={data.oxygenCylinders}
                logs={data.oxygenLogs}
                defaultInspector={effectiveInspector}
                cylinderSchedule={data.cylinderSchedule}
                permission={getTaskPermission('oxygen')}
                onUpdateSchedule={updateCylinderSchedule}
                onUpdateWeekDate={updateCylinderWeekDate}
                onUpdateWeekStaff={updateCylinderWeekStaff}
                onCopyWeek1StaffToAll={copyCylinderWeek1StaffToAll}
                onUpdateWeekRecord={updateCylinderWeekRecord}
                onLogCheck={logOxygenCylinderCheck}
                onUpdateCylinder={updateOxygenCylinder}
                onAddCylinder={addOxygenCylinder}
                onDeleteCylinder={deleteOxygenCylinder}
              />
            )}

            {effectiveActiveNav === 'maintenance' && (
              <MaintenanceFollowUpView
                tickets={data.maintenanceTickets}
                wardName={data.wardName}
                defaultInspector={effectiveInspector}
                permission={getTaskPermission('maintenance')}
                equipmentItems={data.inventory.filter((it) => it.categoryId === 'equipment')}
                onAddTicket={addMaintenanceTicket}
                onUpdateStatus={updateMaintenanceTicketStatus}
                onDeleteTicket={deleteMaintenanceTicket}
                onSyncEquipmentLogs={syncEquipmentToMaintenanceTickets}
                onOpenEquipmentRepairLog={() => {
                  if (isAdmin || allowedInventoryIds.has('equipment')) {
                    setEquipmentTabOnOpen('maintenance');
                    setActiveNav('inv:equipment');
                  }
                }}
                onOpenEnvironmentalRound={() => {
                  if (isAdmin || allowedTaskIds.has('environmental')) {
                    setActiveNav('environmental');
                  }
                }}
              />
            )}

            {effectiveActiveNav === 'history' && (
              <RecordHistoryView
                wardName={data.wardName}
                defaultInspector={effectiveInspector}
                permission={getTaskPermission('history')}
                monthlyHistory={data.monthlyHistory || []}
                activityHistory={data.activityHistory || []}
                retentionMeta={data.historyRetentionMeta}
                onSaveSnapshot={saveMonthlySnapshot}
                onRunCleanup={runSixMonthRetentionCleanup}
                onDeleteMonth={deleteMonthlySnapshot}
              />
            )}
          </main>

          {/* Application Copyright Footer */}
          <footer className="no-print border-t border-slate-200/80 bg-white/75 backdrop-blur-sm px-6 py-3">
            <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                &copy; {new Date().getFullYear()}{' '}
                <span className="font-semibold text-slate-700">Ward 208</span>. All rights reserved.
              </span>
              <span className="text-[11px] text-slate-400">WardCare Schedule</span>
            </div>
          </footer>
        </div>

        {/* Reports, Settings & Backup Modal (Admin Only) */}
        <DataReportModal
          open={isAdmin && reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          data={data}
          categories={allCategories}
          isAdmin={isAdmin}
          canEditWardProfile={isAdmin}
          canExportBackup={isAdmin}
          onSetWardName={setWardName}
          onSetDefaultInspector={setDefaultInspector}
          onImportBackup={importBackupData}
          onMarkBackupDone={markBackupDone}
          onResetData={resetToInitialData}
        />

        {/* Account & Switch User Modal (Credential-Protected) */}
        {profileModalOpen && (
          <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white border border-violet-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold">Account &amp; Switch User</h3>
                  <p className="text-xs text-violet-100 mt-0.5">
                    Sign out or sign in with another {HOSPITAL_ACCOUNT_DOMAIN} account
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="p-1.5 rounded-md text-white/90 hover:bg-white/15 cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
                {/* Active Session Card */}
                {isAdmin ? (
                  <div className="p-3.5 rounded-lg bg-violet-50 border border-violet-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-violet-950 truncate">
                          {accessControl.adminDisplayName} (Active)
                        </div>
                        <div className="text-[11px] font-mono text-violet-800 truncate">
                          {ensureHospitalAccountEmail(accessControl.adminUsername, 'admin')}
                        </div>
                        <div className="text-[11px] text-violet-700">
                          Full Control · Add, Delete &amp; Assign Staff
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileModalOpen(false);
                          setActiveNav('admin-staff');
                        }}
                        className="px-2.5 py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Manage
                      </button>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                        title="Sign out of Admin mode"
                      >
                        <LogOut className="w-3 h-3" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                ) : activeStaff ? (
                  <div className="p-3.5 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                        <UserCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-teal-950 truncate">
                          {activeStaff.name} (Signed In)
                        </div>
                        <div className="text-[11px] font-mono text-teal-800 truncate">
                          {ensureHospitalAccountEmail(
                            activeStaff.email || '',
                            deriveHospitalLocalPart(activeStaff.name, 'staff')
                          )}
                        </div>
                        <div className="text-[11px] text-teal-700 truncate">
                          {activeStaff.roleTitle}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold shrink-0 cursor-pointer"
                      title="Sign out of your staff account"
                    >
                      <LogOut className="w-3 h-3" />
                      Sign Out
                    </button>
                  </div>
                ) : null}

                {/* Self-Service Password Update (Available to Every Signed-In Account: Staff & Admin) */}
                {(isAdmin || activeStaff) && (
                  <form
                    onSubmit={handleAccountChangePassword}
                    className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                        <Lock className="w-3.5 h-3.5 text-teal-600" />
                        Change My Password
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAccountPassword((prev) => !prev)}
                        className="text-[11px] text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {showAccountPassword ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            Show
                          </>
                        )}
                      </button>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Current Password
                      </label>
                      <input
                        type={showAccountPassword ? 'text' : 'password'}
                        required
                        value={currentAccountPassword}
                        onChange={(e) => {
                          setCurrentAccountPassword(e.target.value);
                          setAccountPwdError('');
                          setAccountPwdSaved(false);
                        }}
                        placeholder="Enter current password"
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          New Password (min {MIN_PASSWORD_LENGTH})
                        </label>
                        <input
                          type={showAccountPassword ? 'text' : 'password'}
                          required
                          minLength={MIN_PASSWORD_LENGTH}
                          value={newAccountPassword}
                          onChange={(e) => {
                            setNewAccountPassword(e.target.value);
                            setAccountPwdError('');
                            setAccountPwdSaved(false);
                          }}
                          placeholder={`${MIN_PASSWORD_LENGTH}+ digits/chars`}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Confirm New Password
                        </label>
                        <input
                          type={showAccountPassword ? 'text' : 'password'}
                          required
                          minLength={MIN_PASSWORD_LENGTH}
                          value={confirmAccountPassword}
                          onChange={(e) => {
                            setConfirmAccountPassword(e.target.value);
                            setAccountPwdError('');
                            setAccountPwdSaved(false);
                          }}
                          placeholder="Re-enter new password"
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                    </div>
                    {accountPwdError && (
                      <div className="text-[11px] font-medium text-rose-700">{accountPwdError}</div>
                    )}
                    {accountPwdSaved && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Password updated successfully.
                      </div>
                    )}
                    <button
                      type="submit"
                      className="w-full py-1.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Update My Password
                    </button>
                  </form>
                )}

                {/* Unified Credential Switch Account / Request Reset Form */}
                {modalSwitchMode === 'signin' ? (
                  <form
                    onSubmit={handleCredentialsSignIn}
                    className="p-4 rounded-lg bg-violet-50/70 border border-violet-200 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-violet-950">
                        <KeyRound className="w-4 h-4 text-violet-600" />
                        Switch Account (Admin or Staff)
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(loginUsername.trim());
                          setResetNote('');
                          setResetFeedback(null);
                          setModalSwitchMode('reset');
                        }}
                        className="text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Username ({HOSPITAL_ACCOUNT_DOMAIN})
                        </label>
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={loginUsername}
                          onChange={(e) => {
                            setLoginUsername(e.target.value);
                            setLoginError('');
                          }}
                          placeholder={`username${HOSPITAL_ACCOUNT_DOMAIN}`}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Password (min {MIN_PASSWORD_LENGTH} digits/characters)
                        </label>
                        <div className="relative">
                          <input
                            type={showLoginPassword ? 'text' : 'password'}
                            required
                            minLength={MIN_PASSWORD_LENGTH}
                            autoComplete="current-password"
                            value={loginPassword}
                            onChange={(e) => {
                              setLoginPassword(e.target.value);
                              setLoginError('');
                            }}
                            placeholder={`Enter password (${MIN_PASSWORD_LENGTH}+ chars)`}
                            className="w-full pl-2.5 pr-9 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                            aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {showLoginPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                    {loginError && (
                      <div className="text-[11px] font-medium text-rose-700">{loginError}</div>
                    )}
                    <button
                      type="submit"
                      className="w-full py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Sign In &amp; Switch Account
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={handleSubmitResetRequest}
                    className="p-4 rounded-lg bg-amber-50/80 border border-amber-200 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                        <KeyRound className="w-4 h-4 text-amber-700" />
                        Request Password Reset
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setModalSwitchMode('signin');
                          setResetFeedback(null);
                        }}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Back
                      </button>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Username ({HOSPITAL_ACCOUNT_DOMAIN})
                        </label>
                        <input
                          type="text"
                          required
                          value={resetEmail}
                          onChange={(e) => {
                            setResetEmail(e.target.value);
                            setResetFeedback(null);
                          }}
                          placeholder={`username${HOSPITAL_ACCOUNT_DOMAIN}`}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Optional Note
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={resetNote}
                          onChange={(e) => setResetNote(e.target.value)}
                          placeholder="Optional shift / contact note"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    </div>
                    {resetFeedback && (
                      <div
                        className={`text-[11px] font-medium ${
                          resetFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {resetFeedback.message}
                      </div>
                    )}
                    <button
                      type="submit"
                      className="w-full py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Send Reset Request to Admin
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Read-Only Full Year Plan Viewer Modal (for Staff) */}
        {annualPlanViewerOpen && (
          <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white border border-violet-200 rounded-xl w-full max-w-6xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold">
                    Ward 208 — {currentYear} Full Year Staff Plan
                  </h3>
                  <p className="text-xs text-violet-100 mt-0.5">
                    Green cells indicate your assigned months ({activeStaff?.name || 'Staff'}).
                    During each month, only assigned staff (1–4) can edit; all other staff can view.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAnnualPlanViewerOpen(false)}
                  className="p-1.5 rounded-md text-white/90 hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-auto p-4">
                <table className="w-full text-left border-collapse text-xs min-w-[960px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700 border-r border-slate-200 min-w-[190px]">
                        Task / Inventory
                      </th>
                      {SHORT_MONTH_NAMES.map((mLabel, i) => {
                        const isCur = i + 1 === currentMonth;
                        return (
                          <th
                            key={mLabel}
                            className={`px-2 py-2 text-center text-[11px] font-semibold uppercase border-r border-slate-200/70 last:border-r-0 ${
                              isCur ? 'bg-violet-600 text-white' : 'text-slate-600'
                            }`}
                          >
                            {mLabel}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ...allCategories.map((c) => ({
                        key: `inv:${c.id}`,
                        label: c.shortLabel || c.label,
                      })),
                      {
                        key: 'environmental',
                        label: 'Environmental & Fire',
                      },
                    ].map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/50">
                        <td className="sticky left-0 z-10 bg-white px-3 py-2 font-semibold text-slate-900 border-r border-slate-200">
                          {row.label}
                        </td>
                        {SHORT_MONTH_NAMES.map((mLabel, i) => {
                          const monthNum = i + 1;
                          const ids = (
                            accessControl.annualPlan?.[currentYear]?.[monthNum]?.[row.key] || []
                          ).filter((id) => activeStaffIdSet.has(id));
                          const isMine = activeStaff ? ids.includes(activeStaff.id) : false;
                          const names = ids
                            .map((id) =>
                              accessControl.staffMembers
                                .find((s) => s.id === id)
                                ?.name.replace(/^RN\s+/i, '')
                                .split(' ')[0]
                            )
                            .filter(Boolean) as string[];
                          return (
                            <td
                              key={`${row.key}-${mLabel}`}
                              title={FULL_MONTH_NAMES[i]}
                              className={`px-1.5 py-1.5 text-[10px] border-r border-slate-100 last:border-r-0 align-top ${
                                isMine
                                  ? 'bg-emerald-100/80 text-emerald-950 font-semibold'
                                  : monthNum === currentMonth
                                    ? 'bg-violet-50/40 text-slate-600'
                                    : 'text-slate-600'
                              }`}
                            >
                              {names.length > 0 ? names.join(', ') : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Add Custom Ward Area Modal (Admin Only) */}
        {showNewCategoryModal && isAdmin && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white border border-teal-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 text-white">
                <h3 className="text-base font-semibold text-white">
                  Add Custom Inventory Area
                </h3>
                <p className="text-xs text-cyan-50/90 mt-0.5">
                  Create an extra ward trolley, cabinet, or stock category
                </p>
              </div>
              <form onSubmit={handleCreateCustomCategory} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Area / Trolley Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newCatLabel}
                    onChange={(e) => setNewCatLabel(e.target.value)}
                    placeholder="e.g., Resuscitation Crash Cart"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Optional inspection notes..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCategoryModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                  >
                    Create Area
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
