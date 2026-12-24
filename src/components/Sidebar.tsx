import {
  BriefcaseMedical,
  CalendarCheck,
  ClipboardList,
  Droplets,
  Flame,
  FlaskConical,
  HeartPulse,
  History,
  Package,
  Pill,
  Plus,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserCheck,
  Wind,
  Wrench,
} from 'lucide-react';
import type { CategoryMeta } from '../types/ward';
import { getCategoryColorKey, MODULE_THEMES } from '../utils/moduleTheme';

export type NavSectionId =
  | 'my-tasks'
  | 'schedule'
  | 'crash-cart'
  | 'pharmacy-forms'
  | 'environmental'
  | 'oxygen'
  | 'maintenance'
  | 'history'
  | 'admin-staff'
  | `inv:${string}`;

interface SidebarProps {
  activeNav: NavSectionId;
  onSelectNav: (nav: NavSectionId) => void;
  wardName: string;
  categories: CategoryMeta[];
  overdueTaskCount: number;
  crashCartCount: number;
  categoryAlertCounts: Record<string, number>;
  envAlertCount: number;
  oxygenAlertCount: number;
  openTicketCount: number;
  historyMonthCount?: number;
  onOpenNewCategory: () => void;
  isAdmin?: boolean;
  allowedTaskIds?: Set<string>;
  allowedInventoryIds?: Set<string>;
  editableModuleKeys?: Set<string>;
  staffCount?: number;
  pendingResetCount?: number;
  activeStaffName?: string;
  myCurrentMonthTaskCount?: number;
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

export function Sidebar({
  activeNav,
  onSelectNav,
  wardName,
  categories,
  overdueTaskCount,
  crashCartCount,
  categoryAlertCounts,
  envAlertCount,
  oxygenAlertCount,
  openTicketCount,
  historyMonthCount = 6,
  onOpenNewCategory,
  isAdmin = true,
  allowedTaskIds,
  allowedInventoryIds,
  editableModuleKeys,
  staffCount = 0,
  pendingResetCount = 0,
  activeStaffName,
  myCurrentMonthTaskCount = 0,
}: SidebarProps) {
  const opsItems: Array<{
    id: NavSectionId;
    label: string;
    icon: typeof CalendarCheck;
    theme: (typeof MODULE_THEMES)[keyof typeof MODULE_THEMES];
    count?: number;
    countTone?: string;
  }> = [
    {
      id: 'schedule',
      label: 'Weekly & Monthly Tasks',
      icon: CalendarCheck,
      theme: MODULE_THEMES.teal,
      count: overdueTaskCount > 0 ? overdueTaskCount : undefined,
      countTone: 'text-rose-700',
    },
    {
      id: 'crash-cart',
      label: 'Crash Cart Weekly',
      icon: HeartPulse,
      theme: MODULE_THEMES.rose,
      count: crashCartCount,
      countTone: 'text-rose-700',
    },
    {
      id: 'pharmacy-forms',
      label: 'Pharmacy Forms',
      icon: ClipboardList,
      theme: MODULE_THEMES.indigo,
      count: 7,
      countTone: 'text-indigo-700',
    },
    {
      id: 'oxygen',
      label: 'Oxygen Cylinders',
      icon: Wind,
      theme: MODULE_THEMES.sky,
      count: oxygenAlertCount > 0 ? oxygenAlertCount : undefined,
      countTone: 'text-rose-700',
    },
    {
      id: 'maintenance',
      label: 'Maintenance Follow-Up',
      icon: Wrench,
      theme: MODULE_THEMES.amber,
      count: openTicketCount > 0 ? openTicketCount : undefined,
      countTone: 'text-amber-700',
    },
    {
      id: 'history',
      label: 'Record History (6 Mo)',
      icon: History,
      theme: MODULE_THEMES.emerald,
      count: historyMonthCount,
      countTone: 'text-emerald-700',
    },
  ];

  const visibleOpsItems = isAdmin
    ? opsItems
    : opsItems.filter((item) => !allowedTaskIds || allowedTaskIds.has(item.id));

  const visibleCategories = isAdmin
    ? categories
    : categories.filter((cat) => !allowedInventoryIds || allowedInventoryIds.has(cat.id));

  const adminTheme = MODULE_THEMES.violet;

  return (
    <aside className="w-[274px] shrink-0 bg-white/95 backdrop-blur border-r border-slate-200/90 flex flex-col h-screen sticky top-0 select-none">
      {/* Vibrant Gradient Brand Header */}
      <div className="px-5 py-4 bg-gradient-to-br from-teal-600 via-cyan-600 to-blue-600 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-white/20 ring-1 ring-white/30 text-white flex items-center justify-center shrink-0">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[15px] tracking-tight text-white whitespace-nowrap truncate">
              WardCare Schedule
            </div>
            <div className="text-xs text-cyan-50/90 truncate">{wardName}</div>
          </div>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Ward Modules">
        {/* Signed-In Staff Personal Plan */}
        {!isAdmin && activeStaffName && (
          <div>
            <div className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700/85">
              My Workspace
            </div>
            <button
              type="button"
              onClick={() => onSelectNav('my-tasks')}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-sm transition-all cursor-pointer ${
                activeNav === 'my-tasks'
                  ? MODULE_THEMES.emerald.navActive
                  : `text-slate-700 ${MODULE_THEMES.emerald.navHover}`
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                    activeNav === 'my-tasks'
                      ? MODULE_THEMES.emerald.iconSolid
                      : MODULE_THEMES.emerald.iconSoft
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                </span>
                <span className="truncate">My Monthly &amp; Yearly Plan</span>
              </span>
              <span
                className="font-mono tabular-nums text-xs font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0 ml-2"
                title="Assigned tasks this month"
              >
                {myCurrentMonthTaskCount}
              </span>
            </button>
          </div>
        )}

        {/* Core Schedule & Rounds */}
        {visibleOpsItems.length > 0 && (
          <div>
            <div className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-teal-700/80">
              Ward Operations
            </div>
            <div className="space-y-1">
              {visibleOpsItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectNav(item.id)}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-sm transition-all cursor-pointer ${
                      active ? item.theme.navActive : `text-slate-700 ${item.theme.navHover}`
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          active ? item.theme.iconSolid : item.theme.iconSoft
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`font-mono tabular-nums text-xs font-semibold shrink-0 ml-2 ${
                          item.countTone || 'text-slate-600'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inventory & Expiry Categories */}
        {(visibleCategories.length > 0 || isAdmin) && (
          <div>
            <div className="px-2.5 pb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700/80">
                Inventory &amp; Expiry
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenNewCategory}
                  title="Add custom inventory area"
                  className="w-5 h-5 flex items-center justify-center bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="space-y-1">
              {visibleCategories.map((cat) => {
                const Icon = getCategoryIcon(cat.id);
                const navKey: NavSectionId = `inv:${cat.id}`;
                const alertCount = categoryAlertCounts[cat.id] || 0;
                const active = activeNav === navKey;
                const theme = MODULE_THEMES[getCategoryColorKey(cat.id)];
                const isAssignedThisMonth = !isAdmin && Boolean(editableModuleKeys?.has(navKey));
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onSelectNav(navKey)}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-sm transition-all cursor-pointer ${
                      active ? theme.navActive : `text-slate-700 ${theme.navHover}`
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          active ? theme.iconSolid : theme.iconSoft
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="truncate">{cat.shortLabel}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 ml-2">
                      {isAssignedThisMonth && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200"
                          title="Assigned to you this month (Edit)"
                        >
                          Edit
                        </span>
                      )}
                      {alertCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-semibold text-rose-700">
                          {alertCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              {/* Environmental & Fire (Monthly Task grouped with Inventory & Expiry) */}
              {(() => {
                const envActive = activeNav === 'environmental';
                const envTheme = MODULE_THEMES.orange;
                const envAssignedThisMonth =
                  !isAdmin && Boolean(editableModuleKeys?.has('environmental'));
                return (
                  <button
                    type="button"
                    onClick={() => onSelectNav('environmental')}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-sm transition-all cursor-pointer ${
                      envActive ? envTheme.navActive : `text-slate-700 ${envTheme.navHover}`
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          envActive ? envTheme.iconSolid : envTheme.iconSoft
                        }`}
                      >
                        <Flame className="w-4 h-4" />
                      </span>
                      <span className="truncate">Environmental &amp; Fire</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 ml-2">
                      {envAssignedThisMonth && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200"
                          title="Assigned to you this month (Edit)"
                        >
                          Edit
                        </span>
                      )}
                      {envAlertCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-semibold text-orange-700">
                          {envAlertCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })()}
            </div>
          </div>
        )}

        {/* Administration Section (Admin Only) */}
        {isAdmin && (
          <div className="pt-2 border-t border-slate-200/80">
            <div className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-violet-700/85">
              Administration
            </div>
            <button
              type="button"
              onClick={() => onSelectNav('admin-staff')}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-sm transition-all cursor-pointer ${
                activeNav === 'admin-staff'
                  ? adminTheme.navActive
                  : `text-slate-700 ${adminTheme.navHover}`
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                    activeNav === 'admin-staff' ? adminTheme.iconSolid : adminTheme.iconSoft
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <span className="truncate">Admin &amp; Staff</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0 ml-2">
                {pendingResetCount > 0 && (
                  <span
                    className="font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300"
                    title={`${pendingResetCount} pending password reset request(s)`}
                  >
                    {pendingResetCount} reset
                  </span>
                )}
                <span className="font-mono tabular-nums text-xs font-semibold text-violet-700">
                  {staffCount}
                </span>
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* Application Copyright */}
      <div className="px-4 py-3 border-t border-slate-200/80 bg-slate-50/70 text-[11px] text-slate-500 text-center">
        &copy; {new Date().getFullYear()} <span className="font-semibold text-slate-700">Ward 208</span>. All rights reserved.
      </div>
    </aside>
  );
}
