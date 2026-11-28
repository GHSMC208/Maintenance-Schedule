import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { type PermissionLevel, TASK_MODULE_DEFINITIONS } from '../types/auth';
import type { CategoryMeta, WardAccessControlState, WardStaffMember } from '../types/ward';

interface AdminStaffAssignmentsViewProps {
  accessControl: WardAccessControlState;
  categories: CategoryMeta[];
  onAddStaff: (member: Omit<WardStaffMember, 'id'>) => string;
  onUpdateStaff: (staffId: string, patch: Partial<Omit<WardStaffMember, 'id'>>) => void;
  onDeleteStaff: (staffId: string) => void;
  onSetPermission: (
    staffId: string,
    group: 'task' | 'inventory',
    moduleKey: string,
    level: PermissionLevel
  ) => void;
  onUpdateAdminCredentials: (patch: {
    adminDisplayName?: string;
    adminUsername?: string;
    adminPassword?: string;
  }) => void;
  onSwitchProfile: (profileId: string) => void;
  onSignOutAdmin: () => void;
}

type AdminTab = 'assignments' | 'staff' | 'security';

function normalizeStaffPerm(level?: PermissionLevel): 'none' | 'view' | 'edit' {
  if (level === 'full' || level === 'edit') return 'edit';
  if (level === 'view') return 'view';
  return 'none';
}

export function AdminStaffAssignmentsView({
  accessControl,
  categories,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onSetPermission,
  onUpdateAdminCredentials,
  onSwitchProfile,
  onSignOutAdmin,
}: AdminStaffAssignmentsViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('assignments');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
  const [moduleSearch, setModuleSearch] = useState('');

  // Add / Edit Staff Modal state
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState('Staff Nurse');
  const [formEmail, setFormEmail] = useState('');
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');
  const [formTaskPerms, setFormTaskPerms] = useState<Record<string, PermissionLevel>>({});
  const [formInvPerms, setFormInvPerms] = useState<Record<string, PermissionLevel>>({});

  // Inline delete confirmation state (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin credentials form state
  const [adminDisplayName, setAdminDisplayName] = useState(accessControl.adminDisplayName);
  const [adminUsername, setAdminUsername] = useState(accessControl.adminUsername);
  const [adminPassword, setAdminPassword] = useState(accessControl.adminPassword);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [credentialsSaved, setCredentialsSaved] = useState(false);

  const activeStaffMembers = useMemo(
    () => accessControl.staffMembers.filter((s) => s.status === 'active'),
    [accessControl.staffMembers]
  );

  const visibleStaffForMatrix = useMemo(() => {
    if (selectedStaffFilter === 'all') return activeStaffMembers;
    return activeStaffMembers.filter((s) => s.id === selectedStaffFilter);
  }, [activeStaffMembers, selectedStaffFilter]);

  const filteredTasks = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return TASK_MODULE_DEFINITIONS;
    return TASK_MODULE_DEFINITIONS.filter(
      (m) => m.label.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
    );
  }, [moduleSearch]);

  const filteredCategories = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.shortLabel.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [categories, moduleSearch]);

  const stats = useMemo(() => {
    const totalStaff = accessControl.staffMembers.length;
    const activeCount = activeStaffMembers.length;
    const taskModulesWithStaff = TASK_MODULE_DEFINITIONS.filter((m) =>
      activeStaffMembers.some((s) => normalizeStaffPerm(s.taskPermissions[m.id]) !== 'none')
    ).length;
    const invModulesWithStaff = categories.filter((c) =>
      activeStaffMembers.some((s) => normalizeStaffPerm(s.inventoryPermissions[c.id]) !== 'none')
    ).length;
    return {
      totalStaff,
      activeCount,
      taskModulesWithStaff,
      invModulesWithStaff,
    };
  }, [accessControl.staffMembers, activeStaffMembers, categories]);

  const openAddStaffModal = () => {
    setEditingStaffId(null);
    setFormName('');
    setFormRole('Staff Nurse');
    setFormEmail('');
    setFormStatus('active');
    setFormTaskPerms({ schedule: 'edit' });
    setFormInvPerms({});
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (member: WardStaffMember) => {
    setEditingStaffId(member.id);
    setFormName(member.name);
    setFormRole(member.roleTitle);
    setFormEmail(member.email || '');
    setFormStatus(member.status);
    setFormTaskPerms({ ...member.taskPermissions });
    setFormInvPerms({ ...member.inventoryPermissions });
    setStaffModalOpen(true);
  };

  const handleSaveStaffModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = formName.trim();
    if (!cleanedName) return;
    const cleanedEmail = formEmail.trim();
    const payload: Omit<WardStaffMember, 'id'> = {
      name: cleanedName,
      roleTitle: formRole.trim() || 'Staff Nurse',
      email: cleanedEmail || undefined,
      status: formStatus,
      taskPermissions: formTaskPerms,
      inventoryPermissions: formInvPerms,
    };
    if (editingStaffId) {
      onUpdateStaff(editingStaffId, payload);
    } else {
      onAddStaff(payload);
    }
    setStaffModalOpen(false);
  };

  const toggleModalPermission = (group: 'task' | 'inventory', key: string) => {
    if (group === 'task') {
      setFormTaskPerms((prev) => {
        const current = normalizeStaffPerm(prev[key]);
        const next: PermissionLevel =
          current === 'none' ? 'edit' : current === 'edit' ? 'view' : 'none';
        return { ...prev, [key]: next };
      });
    } else {
      setFormInvPerms((prev) => {
        const current = normalizeStaffPerm(prev[key]);
        const next: PermissionLevel =
          current === 'none' ? 'edit' : current === 'edit' ? 'view' : 'none';
        return { ...prev, [key]: next };
      });
    }
  };

  const handleAssignRowToAll = (
    group: 'task' | 'inventory',
    moduleKey: string,
    level: 'edit' | 'none'
  ) => {
    for (const member of visibleStaffForMatrix) {
      onSetPermission(member.id, group, moduleKey, level);
    }
  };

  const handleSaveAdminCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAdminCredentials({
      adminDisplayName: adminDisplayName.trim() || 'Ward Admin',
      adminUsername: adminUsername.trim() || 'admin',
      adminPassword: adminPassword.trim() || 'admin123',
    });
    setCredentialsSaved(true);
    setTimeout(() => setCredentialsSaved(false), 3000);
  };

  const countAssigned = (map: Record<string, PermissionLevel>, keys: string[]) =>
    keys.filter((k) => normalizeStaffPerm(map[k]) !== 'none').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-violet-100 text-xs font-medium uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Admin Control Center
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              Admin &amp; Staff Task Assignments
            </h2>
            <p className="text-sm text-violet-100/95 max-w-2xl">
              Only the Admin account can add or delete items, tasks, store rooms, and inventory
              areas. Assign specific ward staff to each Ward Operations task and Inventory &amp;
              Expiry category below.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-violet-700 hover:bg-violet-50 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Staff Member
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
            <div className="text-[11px] text-violet-100 font-medium">Admin Authority</div>
            <div className="text-sm font-semibold text-white mt-0.5">
              {accessControl.adminDisplayName} · Full
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">Active Staff</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {stats.activeCount} / {stats.totalStaff}
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">Ward Operations Assigned</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {stats.taskModulesWithStaff} / {TASK_MODULE_DEFINITIONS.length}
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-violet-100 font-medium">
              Inventory &amp; Expiry Assigned
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {stats.invModulesWithStaff} / {categories.length}
            </div>
          </div>
        </div>
      </section>

      {/* Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1.5 bg-white p-1 rounded-lg border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab('assignments')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'assignments'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Task &amp; Inventory Assignments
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
            Admin Account &amp; Authority
          </button>
        </div>

        {activeTab === 'assignments' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Filter task or inventory..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600 w-52"
              />
            </div>
            <select
              value={selectedStaffFilter}
              onChange={(e) => setSelectedStaffFilter(e.target.value)}
              aria-label="Filter by staff member"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              <option value="all">All Active Staff ({activeStaffMembers.length})</option>
              {activeStaffMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: TASK & INVENTORY ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="space-y-6">
          {/* Authority Legend */}
          <div className="bg-white border border-violet-200/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Lock className="w-4 h-4 text-violet-600 shrink-0" />
              <span>
                <strong className="text-slate-900">Admin Add/Delete Lock:</strong> Assigned staff
                can log checks, update quantities/expiries, and print A4 sheets, while adding or
                deleting items &amp; tasks remains exclusive to Admin.
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
                Edit / Log (Assigned)
              </span>
              <span className="inline-flex items-center gap-1 text-sky-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 inline-block" />
                View Only
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 inline-block" />
                Not Assigned
              </span>
            </div>
          </div>

          {activeStaffMembers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Users className="w-8 h-8 text-violet-500 mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-slate-900">No Active Staff Members</h3>
              <p className="text-xs text-slate-500 mt-1">
                Add at least one active staff member to assign Ward Operations and Inventory tasks.
              </p>
              <button
                type="button"
                onClick={openAddStaffModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add First Staff Member
              </button>
            </div>
          ) : (
            <>
              {/* Ward Operations Matrix */}
              <section className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 bg-gradient-to-r from-teal-50 via-cyan-50/70 to-white border-b border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-teal-600" />
                      Ward Operations Assignments
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Assign specific staff to weekly/monthly tasks, crash cart checks, pharmacy
                      forms, environmental rounds, oxygen cylinders, and maintenance follow-up.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-teal-700">
                    {filteredTasks.length} modules
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {filteredTasks.map((mod) => {
                    const assignedForRow = activeStaffMembers.filter(
                      (s) => normalizeStaffPerm(s.taskPermissions[mod.id]) !== 'none'
                    );
                    return (
                      <div
                        key={mod.id}
                        className="p-4 hover:bg-slate-50/60 transition-colors space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-900">
                                {mod.label}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-teal-700 bg-teal-50 border border-teal-200/80 rounded px-1.5 py-0.5">
                                {assignedForRow.length} assigned
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">{mod.description}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAssignRowToAll('task', mod.id, 'edit')}
                              className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                            >
                              Assign All
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAssignRowToAll('task', mod.id, 'none')}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {visibleStaffForMatrix.map((member) => {
                            const level = normalizeStaffPerm(member.taskPermissions[mod.id]);
                            return (
                              <div
                                key={member.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border transition-colors ${
                                  level === 'edit'
                                    ? 'bg-emerald-50/60 border-emerald-200'
                                    : level === 'view'
                                      ? 'bg-sky-50/60 border-sky-200'
                                      : 'bg-white border-slate-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 truncate">
                                    {member.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {member.roleTitle}
                                  </div>
                                </div>
                                <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 shrink-0">
                                  {(['none', 'view', 'edit'] as const).map((opt) => {
                                    const active = level === opt;
                                    const activeStyle =
                                      opt === 'edit'
                                        ? 'bg-emerald-600 text-white'
                                        : opt === 'view'
                                          ? 'bg-sky-600 text-white'
                                          : 'bg-slate-700 text-white';
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          onSetPermission(member.id, 'task', mod.id, opt)
                                        }
                                        className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                                          active
                                            ? activeStyle
                                            : 'text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {opt === 'none' ? 'Off' : opt === 'view' ? 'View' : 'Edit'}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Inventory & Expiry Matrix */}
              <section className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-50 via-violet-50/70 to-white border-b border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      Inventory &amp; Expiry Assignments
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Assign specific staff to Medical Equipment, Store Items, Preparation Room,
                      Trolleys, Stock IV Fluids &amp; Meds, Emergency Transfer Bag, and custom
                      areas.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700">
                    {filteredCategories.length} categories
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {filteredCategories.map((cat) => {
                    const assignedForRow = activeStaffMembers.filter(
                      (s) => normalizeStaffPerm(s.inventoryPermissions[cat.id]) !== 'none'
                    );
                    return (
                      <div
                        key={cat.id}
                        className="p-4 hover:bg-slate-50/60 transition-colors space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-900">
                                {cat.label}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded px-1.5 py-0.5">
                                {assignedForRow.length} assigned
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                              {cat.description}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAssignRowToAll('inventory', cat.id, 'edit')}
                              className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                            >
                              Assign All
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAssignRowToAll('inventory', cat.id, 'none')}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {visibleStaffForMatrix.map((member) => {
                            const level = normalizeStaffPerm(member.inventoryPermissions[cat.id]);
                            return (
                              <div
                                key={member.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border transition-colors ${
                                  level === 'edit'
                                    ? 'bg-emerald-50/60 border-emerald-200'
                                    : level === 'view'
                                      ? 'bg-sky-50/60 border-sky-200'
                                      : 'bg-white border-slate-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 truncate">
                                    {member.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {member.roleTitle}
                                  </div>
                                </div>
                                <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 shrink-0">
                                  {(['none', 'view', 'edit'] as const).map((opt) => {
                                    const active = level === opt;
                                    const activeStyle =
                                      opt === 'edit'
                                        ? 'bg-emerald-600 text-white'
                                        : opt === 'view'
                                          ? 'bg-sky-600 text-white'
                                          : 'bg-slate-700 text-white';
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          onSetPermission(member.id, 'inventory', cat.id, opt)
                                        }
                                        className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                                          active
                                            ? activeStyle
                                            : 'text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {opt === 'none' ? 'Off' : opt === 'view' ? 'View' : 'Edit'}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: STAFF DIRECTORY */}
      {activeTab === 'staff' && (
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Ward Staff Directory</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Add nurses or ward coordinators, edit their task assignments, or switch into a staff
                profile to preview their restricted view.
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
                  <th className="px-4 py-3 text-center">Ward Ops</th>
                  <th className="px-4 py-3 text-center">Inventory &amp; Expiry</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {accessControl.staffMembers.map((member) => {
                  const taskKeys = TASK_MODULE_DEFINITIONS.map((m) => m.id);
                  const invKeys = categories.map((c) => c.id);
                  const assignedTasks = countAssigned(member.taskPermissions, taskKeys);
                  const assignedInvs = countAssigned(member.inventoryPermissions, invKeys);
                  const confirming = confirmDeleteId === member.id;

                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{member.name}</div>
                        {member.email && (
                          <div className="text-[11px] text-slate-500 font-mono">{member.email}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{member.roleTitle}</td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums font-semibold text-teal-700">
                        {assignedTasks} / {taskKeys.length}
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums font-semibold text-indigo-700">
                        {assignedInvs} / {invKeys.length}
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
                          {member.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => onSwitchProfile(member.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200 cursor-pointer"
                              title="Switch to this staff member's workspace"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Use as Staff
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditStaffModal(member)}
                            className="p-1.5 rounded-md text-slate-600 hover:text-violet-700 hover:bg-violet-50 cursor-pointer"
                            title="Edit staff & assignments"
                          >
                            <Pencil className="w-3.5 h-3.5" />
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
                {accessControl.staffMembers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No staff members added yet. Click &ldquo;Add Staff Member&rdquo; to create
                      one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: ADMIN ACCOUNT & AUTHORITY */}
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
                  Required when switching back from a Staff profile to Admin full control.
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
                  Admin Username
                </label>
                <input
                  type="text"
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Password
                </label>
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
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
              </div>

              <div className="pt-1 flex items-center justify-between gap-3">
                {credentialsSaved ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Admin credentials saved
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Default: <span className="font-mono">admin / admin123</span>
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
                  Role Authority Breakdown
                </h3>
                <p className="text-xs text-slate-500">
                  How permissions are enforced across Ward Operations and Inventory &amp; Expiry.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-lg bg-violet-50/70 border border-violet-200">
                <div className="font-semibold text-violet-900">Admin (Full Control)</div>
                <ul className="mt-1.5 space-y-1 text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Add &amp; delete inventory items, tasks, store rooms, cylinders, and custom areas
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Add, edit, deactivate, or delete ward staff and assign their modules
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Export/import JSON backups, update ward profile, and reset ward data
                  </li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="font-semibold text-emerald-900">
                  Assigned Staff (Edit / Log)
                </div>
                <ul className="mt-1.5 space-y-1 text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Sees only their assigned Ward Operations and Inventory &amp; Expiry sections
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Can perform checks, update stock counts/expiry dates, and print official A4
                    reports
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Cannot add or delete items, tasks, store rooms, or access Admin settings
                  </li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200">
                <div className="font-semibold text-sky-900">Assigned Staff (View Only)</div>
                <p className="mt-1 text-slate-700">
                  Can view assigned checklists and print A4 reports; all editing, adding, and
                  deleting controls are disabled.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ADD / EDIT STAFF MODAL */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-violet-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">
                  {editingStaffId ? 'Edit Staff Member & Assignments' : 'Add Ward Staff Member'}
                </h3>
                <p className="text-xs text-violet-100 mt-0.5">
                  Click any module below to cycle between Off, Edit / Log, and View Only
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

            <form
              onSubmit={handleSaveStaffModal}
              className="flex-1 overflow-y-auto p-5 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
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
                    Hospital Email (optional)
                  </label>
                  <input
                    type="text"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="name@hospitals.gov.bh"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-600"
                  />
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
              </div>

              {/* Quick Assignment Picker: Ward Operations */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  Ward Operations Tasks
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TASK_MODULE_DEFINITIONS.map((mod) => {
                    const level = normalizeStaffPerm(formTaskPerms[mod.id]);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => toggleModalPermission('task', mod.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                          level === 'edit'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : level === 'view'
                              ? 'bg-sky-50 border-sky-300 text-sky-950'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="font-medium truncate">{mod.label}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                            level === 'edit'
                              ? 'bg-emerald-600 text-white'
                              : level === 'view'
                                ? 'bg-sky-600 text-white'
                                : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {level === 'edit' ? 'Edit / Log' : level === 'view' ? 'View' : 'Off'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Assignment Picker: Inventory & Expiry */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  Inventory &amp; Expiry Categories
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {categories.map((cat) => {
                    const level = normalizeStaffPerm(formInvPerms[cat.id]);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleModalPermission('inventory', cat.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                          level === 'edit'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : level === 'view'
                              ? 'bg-sky-50 border-sky-300 text-sky-950'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="font-medium truncate">{cat.shortLabel}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                            level === 'edit'
                              ? 'bg-emerald-600 text-white'
                              : level === 'view'
                                ? 'bg-sky-600 text-white'
                                : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {level === 'edit' ? 'Edit / Log' : level === 'view' ? 'View' : 'Off'}
                        </span>
                      </button>
                    );
                  })}
                </div>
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
