import {
  ChevronDown,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Menu,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useMemo, useState } from 'react';
import { AdminStaffAssignmentsView } from './components/AdminStaffAssignmentsView';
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
import { CORE_CATEGORIES, createInitialAccessControl } from './data/initialWardData';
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
    updateMonthlyStoreForm,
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
    setStaffModulePermission,
    updateAdminCredentials,
    saveMonthlySnapshot,
    runSixMonthRetentionCleanup,
    deleteMonthlySnapshot,
    importBackupData,
    markBackupDone,
    resetToInitialData,
  } = useWardStore();

  const today = getTodayIso();
  const [activeNav, setActiveNav] = useState<NavSectionId>('schedule');
  const [equipmentTabOnOpen, setEquipmentTabOnOpen] = useState<'inventory' | 'maintenance'>(
    'inventory'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const [showNewCategoryModal, setShowNewCategoryModal] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // User Switcher & Admin Unlock Modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [unlockUsername, setUnlockUsername] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');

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

  const getTaskPermission = (taskKey: string): PermissionLevel => {
    if (isAdmin) return 'full';
    return capStaffPermission(activeStaff?.taskPermissions[taskKey]);
  };

  const getInventoryPermission = (catId: string): PermissionLevel => {
    if (isAdmin) return 'full';
    return capStaffPermission(activeStaff?.inventoryPermissions[catId]);
  };

  const allowedTaskIds = useMemo(() => {
    const set = new Set<string>();
    for (const def of TASK_MODULE_DEFINITIONS) {
      const perm = isAdmin ? 'full' : capStaffPermission(activeStaff?.taskPermissions[def.id]);
      if (perm !== 'none') set.add(def.id);
    }
    return set;
  }, [isAdmin, activeStaff]);

  const allowedInventoryIds = useMemo(() => {
    const set = new Set<string>();
    for (const cat of allCategories) {
      const perm = isAdmin
        ? 'full'
        : capStaffPermission(activeStaff?.inventoryPermissions[cat.id]);
      if (perm !== 'none') set.add(cat.id);
    }
    return set;
  }, [isAdmin, activeStaff, allCategories]);

  // Ensure activeNav is always permitted for the active user
  const effectiveActiveNav = useMemo<NavSectionId | null>(() => {
    if (isAdmin) return activeNav;
    if (activeNav !== 'admin-staff') {
      if (activeNav.startsWith('inv:')) {
        if (allowedInventoryIds.has(activeNav.slice(4))) return activeNav;
      } else if (allowedTaskIds.has(activeNav)) {
        return activeNav;
      }
    }
    // Fallback to first accessible module
    for (const def of TASK_MODULE_DEFINITIONS) {
      if (allowedTaskIds.has(def.id)) return def.id;
    }
    for (const cat of allCategories) {
      if (allowedInventoryIds.has(cat.id)) return `inv:${cat.id}`;
    }
    return null;
  }, [isAdmin, activeNav, allowedTaskIds, allowedInventoryIds, allCategories]);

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
    if (effectiveActiveNav === 'admin-staff') return 'Admin & Staff Assignments';
    if (effectiveActiveNav === 'schedule') return 'Weekly & Monthly Schedule';
    if (effectiveActiveNav === 'crash-cart') return 'Crash Cart Weekly Check (Appendix 2)';
    if (effectiveActiveNav === 'pharmacy-forms') return 'Pharmacy & Store Printable Forms';
    if (effectiveActiveNav === 'environmental') return 'Environmental Round & Fire Safety';
    if (effectiveActiveNav === 'oxygen') return 'Weekly Oxygen Cylinders Tool';
    if (effectiveActiveNav === 'maintenance') return 'Maintenance Follow-Up';
    if (effectiveActiveNav === 'history') return 'Record History (6 Months)';
    if (activeCategory) return activeCategory.label;
    return 'Assigned Ward Tasks';
  }, [effectiveActiveNav, activeCategory]);

  // Staff members currently assigned to the active module (for the slim Assigned Staff strip)
  const currentModuleAssignedStaff = useMemo(() => {
    if (!effectiveActiveNav || effectiveActiveNav === 'admin-staff') return [];
    const isInv = effectiveActiveNav.startsWith('inv:');
    const key = isInv ? effectiveActiveNav.slice(4) : effectiveActiveNav;
    return accessControl.staffMembers
      .filter((s) => s.status === 'active')
      .map((s) => ({
        member: s,
        level: capStaffPermission(
          isInv ? s.inventoryPermissions[key] : s.taskPermissions[key]
        ),
      }))
      .filter((entry) => entry.level !== 'none');
  }, [effectiveActiveNav, accessControl.staffMembers]);

  const currentModuleStaffPermission: PermissionLevel = useMemo(() => {
    if (isAdmin) return 'full';
    if (!effectiveActiveNav || effectiveActiveNav === 'admin-staff') return 'none';
    if (effectiveActiveNav.startsWith('inv:')) {
      return getInventoryPermission(effectiveActiveNav.slice(4));
    }
    return getTaskPermission(effectiveActiveNav);
  }, [isAdmin, effectiveActiveNav, activeStaff]);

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
    setUnlockUsername(accessControl.adminUsername);
    setUnlockPassword('');
    setUnlockError('');
    setProfileModalOpen(true);
  };

  const handleAdminUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const enteredUser = unlockUsername.trim().toLowerCase();
    const expectedUser = accessControl.adminUsername.trim().toLowerCase();
    if (enteredUser === expectedUser && unlockPassword === accessControl.adminPassword) {
      switchActiveProfile('admin');
      setUnlockPassword('');
      setUnlockError('');
      setProfileModalOpen(false);
    } else {
      setUnlockError('Invalid Admin username or password.');
    }
  };

  const handleSwitchToStaff = (staffId: string) => {
    switchActiveProfile(staffId);
    setProfileModalOpen(false);
  };

  const handleSignOutAdmin = () => {
    const firstActiveStaff = accessControl.staffMembers.find((s) => s.status === 'active');
    switchActiveProfile(firstActiveStaff ? firstActiveStaff.id : '');
    setProfileModalOpen(false);
  };

  const activeTheme = useMemo(
    () => getNavTheme(effectiveActiveNav || 'schedule'),
    [effectiveActiveNav]
  );

  const activeStaffCount = accessControl.staffMembers.filter((s) => s.status === 'active').length;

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
            staffCount={activeStaffCount}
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
                staffCount={activeStaffCount}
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
                    {effectiveActiveNav === 'admin-staff' ? 'Administration' : 'Ward Operations'}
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

                {/* Active Profile / Role Switcher */}
                <button
                  type="button"
                  onClick={openProfileSwitcher}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isAdmin
                      ? 'bg-violet-50/90 border-violet-200 text-violet-900 hover:bg-violet-100'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                  title="Switch active user or unlock Admin mode"
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  )}
                  <span className="max-w-[140px] truncate font-semibold">
                    {isAdmin
                      ? accessControl.adminDisplayName
                      : activeStaff?.name || 'Admin Signed Out'}
                  </span>
                  <span
                    className={`hidden sm:inline text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                      isAdmin
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isAdmin ? 'Admin' : activeStaff ? 'Staff' : 'Locked'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${activeTheme.primaryBtn}`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Reports &amp; Backup
                </button>
              </div>
            </div>
          </header>

          {/* Active View Content */}
          <main className="flex-1 p-6 max-w-[1380px] w-full mx-auto">
            {/* Slim Assigned Staff Strip for Ward Operations & Inventory views */}
            {effectiveActiveNav && effectiveActiveNav !== 'admin-staff' && (
              <div className="no-print mb-4 px-3.5 py-2 rounded-lg bg-white/90 border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 shrink-0">
                    <Users className="w-3.5 h-3.5 text-violet-600" />
                    Assigned Staff:
                  </span>
                  {currentModuleAssignedStaff.length > 0 ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {currentModuleAssignedStaff.map(({ member, level }) => (
                        <span
                          key={member.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium ${
                            level === 'edit'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-sky-50 text-sky-800 border-sky-200'
                          }`}
                        >
                          <span>{member.name}</span>
                          <span className="opacity-75">
                            ({level === 'edit' ? 'Edit' : 'View'})
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-500">Admin only (no staff assigned yet)</span>
                  )}
                </div>

                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setActiveNav('admin-staff')}
                    className="inline-flex items-center gap-1 text-violet-700 hover:text-violet-900 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Assign Staff
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 whitespace-nowrap shrink-0">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    {currentModuleStaffPermission === 'edit'
                      ? 'Assigned (Edit / Log) · Add & Delete restricted to Admin'
                      : 'View Only · Editing restricted'}
                  </span>
                )}
              </div>
            )}

            {/* Empty State if Staff Member has zero assignments */}
            {!effectiveActiveNav && !isAdmin && (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto mt-10 shadow-xs">
                <Lock className="w-9 h-9 text-violet-500 mx-auto mb-3" />
                <h2 className="text-base font-semibold text-slate-900">
                  {activeStaff
                    ? `No Tasks Assigned to ${activeStaff.name}`
                    : 'No Active Staff Profile Selected'}
                </h2>
                <p className="text-xs text-slate-600 mt-1.5">
                  {activeStaff
                    ? 'Ask the Ward Admin to assign Ward Operations or Inventory & Expiry sections to your profile, or sign in as Admin to manage assignments.'
                    : 'Admin is signed out by default. Sign in as Admin to add staff or assign Ward Operations and Inventory tasks.'}
                </p>
                <button
                  type="button"
                  onClick={openProfileSwitcher}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Switch User / Unlock Admin
                </button>
              </div>
            )}

            {effectiveActiveNav === 'admin-staff' && isAdmin && (
              <AdminStaffAssignmentsView
                accessControl={accessControl}
                categories={allCategories}
                onAddStaff={addStaffMember}
                onUpdateStaff={updateStaffMember}
                onDeleteStaff={deleteStaffMember}
                onSetPermission={setStaffModulePermission}
                onUpdateAdminCredentials={updateAdminCredentials}
                onSwitchProfile={handleSwitchToStaff}
                onSignOutAdmin={handleSignOutAdmin}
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
                onUpdateMonthlyStore={updateMonthlyStoreForm}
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

        {/* Reports, Settings & Backup Modal */}
        <DataReportModal
          open={reportModalOpen}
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

        {/* Switch User / Admin Unlock Modal */}
        {profileModalOpen && (
          <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white border border-violet-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold">Switch Active User</h3>
                  <p className="text-xs text-violet-100 mt-0.5">
                    Admin holds full Add/Delete control · Staff access only assigned modules
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="p-1.5 rounded-md text-white/90 hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
                {/* Admin Section */}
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
                        onClick={handleSignOutAdmin}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                        title="Sign out of Admin mode"
                      >
                        <LogOut className="w-3 h-3" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleAdminUnlockSubmit}
                    className="p-4 rounded-lg bg-violet-50/70 border border-violet-200 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-violet-950">
                      <KeyRound className="w-4 h-4 text-violet-600" />
                      Unlock Admin Account (Add &amp; Delete Control)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Admin Username
                        </label>
                        <input
                          type="text"
                          required
                          value={unlockUsername}
                          onChange={(e) => {
                            setUnlockUsername(e.target.value);
                            setUnlockError('');
                          }}
                          placeholder="admin"
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={unlockPassword}
                          onChange={(e) => {
                            setUnlockPassword(e.target.value);
                            setUnlockError('');
                          }}
                          placeholder="Enter password"
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                        />
                      </div>
                    </div>
                    {unlockError && (
                      <div className="text-[11px] font-medium text-rose-700">{unlockError}</div>
                    )}
                    <button
                      type="submit"
                      className="w-full py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Switch to Admin
                    </button>
                  </form>
                )}

                {/* Staff Switcher List */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Ward Staff Profiles
                  </div>
                  <div className="space-y-1.5">
                    {accessControl.staffMembers
                      .filter((s) => s.status === 'active')
                      .map((member) => {
                        const isCurrent = activeStaff?.id === member.id;
                        const tCount = TASK_MODULE_DEFINITIONS.filter(
                          (m) => capStaffPermission(member.taskPermissions[m.id]) !== 'none'
                        ).length;
                        const iCount = allCategories.filter(
                          (c) => capStaffPermission(member.inventoryPermissions[c.id]) !== 'none'
                        ).length;
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => handleSwitchToStaff(member.id)}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                              isCurrent
                                ? 'bg-teal-50 border-teal-300 text-teal-950'
                                : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{member.name}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {member.roleTitle} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {tCount} Ops · {iCount} Inv
                                </span>
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                                isCurrent
                                  ? 'bg-teal-600 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {isCurrent ? 'Active' : 'Switch'}
                            </span>
                          </button>
                        );
                      })}
                    {activeStaffCount === 0 && (
                      <p className="text-xs text-slate-500 py-2">
                        No active staff profiles yet. Add staff in Admin &amp; Staff Assignments.
                      </p>
                    )}
                  </div>
                </div>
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
