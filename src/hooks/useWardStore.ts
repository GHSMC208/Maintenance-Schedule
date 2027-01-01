import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createInitialBloodTrolleyItems,
  createInitialBloodTrolleySdItems,
} from '../data/bloodTrolleySeed';
import { createInitialCrashCarts } from '../data/crashCartSeed';
import {
  createInitialEquipmentItems,
  createInitialEquipmentMaintenanceLogs,
} from '../data/equipmentSeed';
import {
  CORE_CATEGORIES,
  createDefaultSectionPeriodMeta,
  createInitialAccessControl,
  createInitialAnnualPlanForYear,
  createInitialSectionMeta,
  createInitialWardData,
  MAX_STAFF_PER_TASK,
} from '../data/initialWardData';
import {
  createInitialIvMedsAuditMeta,
  createInitialIvMedsItems,
} from '../data/ivMedsSeed';
import { createInitialPharmacyForms } from '../data/pharmacyFormsSeed';
import {
  createInitialPrepRoomItems,
  DEFAULT_PREP_ROOM_CCU_COMMENTS,
} from '../data/prepRoomSeed';
import { createInitialProcedureTrolleyItems } from '../data/procedureTrolleySeed';
import {
  createInitialStoreItems,
  DEFAULT_STORE_ROOM_ID,
  DEFAULT_STORE_ROOMS,
} from '../data/storeItemsSeed';
import {
  createInitialTransferBagItems,
  createInitialTransferBagMeta,
} from '../data/transferBagSeed';
import {
  buildCylinderWeeksForMonth,
  createDefaultWeekStaff,
  createInitialCylinderSchedule,
  createInitialOfficialCylinders,
} from '../data/oxygenCylinderSeed';
import {
  createInitialEnvironmentalRoundMeta,
  migrateLegacyEnvironmentalChecks,
  responseToResult,
} from '../data/environmentalRoundSeed';
import type { PermissionLevel } from '../types/auth';
import type {
  AnnualPlanByYear,
  CadChecklistForm,
  CategoryMeta,
  CrashCartChecklist,
  CylinderMonthlySchedule,
  CylinderWeekRowRecord,
  CylinderWeekStaffMember,
  EnvironmentalCheckItem,
  EnvironmentalResponse,
  EnvironmentalRoundMeta,
  EquipmentMaintenanceLogEntry,
  EquipmentStatus,
  HistoryModuleTag,
  InventoryItem,
  IvMedsAuditMeta,
  MaintenanceTicket,
  MonthlyStoreChecklistForm,
  OxygenCheckLog,
  OxygenCylinder,
  PasswordResetRequest,
  PharmacyCatalogItem,
  PharmacyFormsState,
  PharmacyRequestForm,
  RoundCheckResult,
  ScheduleTask,
  SectionPeriodMeta,
  StoreRoomList,
  TicketStatus,
  TransferBagChecklistMeta,
  WardAccessControlState,
  WardStaffMember,
  WardStoreData,
  WeeklyStockChecklistForm,
  WeeklyStockFormId,
} from '../types/ward';
import {
  addDaysIso,
  addMonthsIso,
  autoCorrectDateInput,
  getTodayIso,
} from '../utils/dateUtils';
import {
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_STAFF_PASSWORD,
  deriveHospitalLocalPart,
  ensureHospitalAccountEmail,
  HOSPITAL_ACCOUNT_DOMAIN,
  isHospitalAccountEmail,
  isValidAccountPassword,
} from '../utils/hospitalAccount';
import {
  buildMonthlySnapshot,
  createHistoryLogEntry,
  createInitialSixMonthHistory,
  formatMonthKeyLabel,
  getMonthKey,
  HISTORY_RETENTION_MONTHS,
  pruneHistoryToSixMonths,
} from '../utils/historyRetention';
import { syncPharmacyFormItemsIntoIvMeds } from '../utils/ivMedsSync';
import {
  isoToSlashDate,
  mapTicketDeptToServiceDept,
  mapTicketStatusToEquipmentLogStatus,
  syncMaintenanceTicketsFromEquipmentLogs,
} from '../utils/maintenanceSync';
import { syncNearExpiryInPharmacyForms } from '../utils/nearExpirySync';

export interface AddMaintenanceTicketSyncOptions {
  syncToEnvironmentalLog?: boolean;
  syncToEquipmentLog?: boolean;
  equipmentItemId?: string;
  equipmentName?: string;
  tableName?: string;
  mohNumber?: string;
  workOrderNo?: string;
}

const STORAGE_KEY = 'wardcare_schedule_store_v1';

function migrateLegacyTransferBagInventory(inventory: InventoryItem[]): InventoryItem[] {
  const tbItems = inventory.filter((it) => it.categoryId === 'transfer-bag');
  const isLegacyThree =
    tbItems.length === 3 &&
    tbItems.every((it) => it.id === 'tb-01' || it.id === 'tb-02' || it.id === 'tb-03') &&
    tbItems.some((it) => it.name.includes('Adult Bag-Valve-Mask'));

  if (!isLegacyThree) return inventory;

  const nonTb = inventory.filter((it) => it.categoryId !== 'transfer-bag');
  return [...nonTb, ...createInitialTransferBagItems(getTodayIso())];
}

function migrateLegacyStoreInventory(
  inventory: InventoryItem[],
  today: string
): InventoryItem[] {
  const storeItems = inventory.filter((it) => it.categoryId === 'store');
  const isLegacyFour =
    storeItems.length === 4 &&
    storeItems.every((it) => ['st-01', 'st-02', 'st-03', 'st-04'].includes(it.id)) &&
    storeItems.some((it) => it.name.includes('Sterile Gauze Swabs 10x10cm'));

  if (isLegacyFour) {
    const nonStore = inventory.filter((it) => it.categoryId !== 'store');
    return [...nonStore, ...createInitialStoreItems(today)];
  }

  return inventory.map((it) => {
    if (it.categoryId !== 'store') return it;
    const normalizedLocation =
      it.locationDetail === 'STATIONARY STORE - GFO - GSS'
        ? 'STATIONARY STORE'
        : it.locationDetail;
    const normalizedRoom = it.storeRoomId || DEFAULT_STORE_ROOM_ID;
    if (normalizedLocation === it.locationDetail && normalizedRoom === it.storeRoomId) {
      return it;
    }
    return {
      ...it,
      locationDetail: normalizedLocation,
      storeRoomId: normalizedRoom,
    };
  });
}

function hydrateStoreRooms(raw?: StoreRoomList[]): StoreRoomList[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_STORE_ROOMS.map((room) => ({ ...room }));
  }
  const cleaned = raw
    .filter((room) => room && typeof room.id === 'string' && room.id.trim())
    .map((room) => ({
      id: room.id.trim(),
      name: room.name?.trim() || 'Store Room',
      description: room.description?.trim() || undefined,
    }));
  return cleaned.length > 0 ? cleaned : DEFAULT_STORE_ROOMS.map((room) => ({ ...room }));
}

function hydrateAccessControl(
  raw?: WardAccessControlState,
  forceSignedOut = false
): WardAccessControlState {
  const defaults = createInitialAccessControl();
  if (!raw || typeof raw !== 'object') return defaults;

  const staffMembers: WardStaffMember[] = Array.isArray(raw.staffMembers)
    ? raw.staffMembers
        .filter((s) => s && typeof s.id === 'string' && s.id.trim() && typeof s.name === 'string')
        .map((s) => {
          const cleanName = s.name.trim() || 'Ward Staff';
          return {
            id: s.id.trim(),
            name: cleanName,
            email: ensureHospitalAccountEmail(
              s.email || '',
              deriveHospitalLocalPart(cleanName, 'staff')
            ),
            password:
              typeof s.password === 'string' && isValidAccountPassword(s.password)
                ? s.password.trim()
                : DEFAULT_STAFF_PASSWORD,
            roleTitle: s.roleTitle?.trim() || 'Staff Nurse',
            status: s.status === 'inactive' ? 'inactive' : 'active',
            taskPermissions:
              s.taskPermissions && typeof s.taskPermissions === 'object'
                ? {
                    history: 'view',
                    ...s.taskPermissions,
                  }
                : { history: 'view' },
            inventoryPermissions:
              s.inventoryPermissions && typeof s.inventoryPermissions === 'object'
                ? { ...s.inventoryPermissions }
                : {},
          };
        })
    : defaults.staffMembers;

  const isStaffActive = staffMembers.some(
    (s) => s.id === raw.activeProfileId && s.status === 'active'
  );
  const resolvedProfileId = forceSignedOut
    ? ''
    : raw.activeProfileId === 'admin'
      ? 'admin'
      : isStaffActive
        ? raw.activeProfileId
        : '';

  const validStaffIds = new Set(staffMembers.map((s) => s.id));
  const currentYear = Number(getTodayIso().slice(0, 4)) || new Date().getFullYear();

  const sanitizedAnnualPlan: AnnualPlanByYear = {};
  if (raw.annualPlan && typeof raw.annualPlan === 'object') {
    for (const [yearStr, yearObj] of Object.entries(raw.annualPlan)) {
      const yr = Number(yearStr);
      if (!Number.isInteger(yr) || yr < 2020 || yr > 2100 || !yearObj || typeof yearObj !== 'object') {
        continue;
      }
      const cleanYear: Record<number, Record<string, string[]>> = {};
      for (let m = 1; m <= 12; m += 1) {
        const rawMonth = (yearObj as Record<number, Record<string, string[]>>)[m];
        const cleanMonth: Record<string, string[]> = {};
        if (rawMonth && typeof rawMonth === 'object') {
          for (const [modKey, ids] of Object.entries(rawMonth)) {
            if (Array.isArray(ids)) {
              const uniqueValid = Array.from(
                new Set(ids.filter((id) => typeof id === 'string' && validStaffIds.has(id)))
              ).slice(0, MAX_STAFF_PER_TASK);
              cleanMonth[modKey] = uniqueValid;
            }
          }
        }
        cleanYear[m] = cleanMonth;
      }
      sanitizedAnnualPlan[yr] = cleanYear;
    }
  }

  if (!sanitizedAnnualPlan[currentYear]) {
    sanitizedAnnualPlan[currentYear] = createInitialAnnualPlanForYear(staffMembers);
  }

  const sanitizedResetRequests: PasswordResetRequest[] = Array.isArray(raw.passwordResetRequests)
    ? raw.passwordResetRequests
        .filter(
          (r) =>
            r &&
            typeof r.id === 'string' &&
            typeof r.staffId === 'string' &&
            validStaffIds.has(r.staffId)
        )
        .map((r) => {
          const member = staffMembers.find((s) => s.id === r.staffId);
          return {
            id: r.id,
            staffId: r.staffId,
            staffName: member?.name || r.staffName || 'Ward Staff',
            accountEmail: ensureHospitalAccountEmail(
              member?.email || r.accountEmail || '',
              deriveHospitalLocalPart(member?.name || r.staffName || 'staff', 'staff')
            ),
            requestedAt:
              typeof r.requestedAt === 'string' && r.requestedAt
                ? r.requestedAt
                : new Date().toISOString(),
            note: typeof r.note === 'string' && r.note.trim() ? r.note.trim() : undefined,
            status: r.status === 'resolved' ? ('resolved' as const) : ('pending' as const),
            resolvedAt: typeof r.resolvedAt === 'string' ? r.resolvedAt : undefined,
            resolvedBy: typeof r.resolvedBy === 'string' ? r.resolvedBy : undefined,
          };
        })
        .slice(0, 50)
    : [];

  return {
    adminUsername: ensureHospitalAccountEmail(
      raw.adminUsername?.trim() || defaults.adminUsername,
      'admin'
    ),
    adminPassword:
      raw.adminPassword && isValidAccountPassword(raw.adminPassword)
        ? raw.adminPassword.trim()
        : defaults.adminPassword || DEFAULT_ADMIN_PASSWORD,
    adminDisplayName: raw.adminDisplayName?.trim() || defaults.adminDisplayName,
    activeProfileId: resolvedProfileId,
    staffMembers,
    annualPlan: sanitizedAnnualPlan,
    passwordResetRequests: sanitizedResetRequests,
  };
}

function hydrateAndPruneHistory(
  store: WardStoreData,
  today: string
): Pick<WardStoreData, 'monthlyHistory' | 'activityHistory' | 'historyRetentionMeta' | 'oxygenLogs'> {
  const categories = [...CORE_CATEGORIES, ...(store.customCategories || [])];
  const hasMonthly = Array.isArray(store.monthlyHistory) && store.monthlyHistory.length > 0;
  const seeded = hasMonthly ? null : createInitialSixMonthHistory(store, categories, today);

  const rawMonthly = hasMonthly ? store.monthlyHistory! : seeded!.monthlyHistory;
  const rawActivity = Array.isArray(store.activityHistory)
    ? store.activityHistory
    : seeded?.activityHistory || [];

  // Ensure current calendar month exists in monthlyHistory
  const currentMonthKey = getMonthKey(today);
  const hasCurrentMonth = rawMonthly.some((snap) => snap.monthKey === currentMonthKey);
  const withCurrentMonth = hasCurrentMonth
    ? rawMonthly
    : [
        buildMonthlySnapshot(
          store,
          categories,
          currentMonthKey,
          store.defaultInspector || 'Ward Admin',
          today,
          true
        ),
        ...rawMonthly,
      ];

  const pruned = pruneHistoryToSixMonths({
    monthlyHistory: withCurrentMonth,
    activityHistory: rawActivity,
    oxygenLogs: Array.isArray(store.oxygenLogs) ? store.oxygenLogs : [],
    referenceDateIso: today,
    maxMonths: HISTORY_RETENTION_MONTHS,
  });

  const prevMeta = store.historyRetentionMeta;
  const hadAutoDeletions = pruned.deletedMonths.length > 0 || pruned.deletedEntriesCount > 0;

  return {
    monthlyHistory: pruned.monthlyHistory,
    activityHistory: pruned.activityHistory,
    oxygenLogs: pruned.oxygenLogs,
    historyRetentionMeta: {
      retentionMonths: HISTORY_RETENTION_MONTHS,
      lastPrunedAt: hadAutoDeletions
        ? new Date().toISOString()
        : prevMeta?.lastPrunedAt || new Date().toISOString(),
      lastDeletedMonths: hadAutoDeletions
        ? pruned.deletedMonths
        : prevMeta?.lastDeletedMonths || [],
      lastDeletedEntriesCount: hadAutoDeletions
        ? pruned.deletedEntriesCount
        : prevMeta?.lastDeletedEntriesCount || 0,
    },
  };
}

function appendHistoryEvent(
  prev: WardStoreData,
  event: {
    module: HistoryModuleTag;
    action: string;
    summary: string;
    actor?: string;
    date?: string;
  }
): Pick<WardStoreData, 'monthlyHistory' | 'activityHistory' | 'oxygenLogs' | 'historyRetentionMeta'> {
  const today = event.date || getTodayIso();
  const actor = event.actor?.trim() || prev.defaultInspector || 'Ward Admin';
  const entry = createHistoryLogEntry({
    date: today,
    module: event.module,
    action: event.action,
    summary: event.summary,
    actor,
  });

  const categories = [...CORE_CATEGORIES, ...(prev.customCategories || [])];
  const currentMonthKey = getMonthKey(today);
  const updatedCurrentSnap = buildMonthlySnapshot(
    prev,
    categories,
    currentMonthKey,
    actor,
    today,
    true
  );

  const existingMonthly = Array.isArray(prev.monthlyHistory) ? prev.monthlyHistory : [];
  const nextMonthly = [
    updatedCurrentSnap,
    ...existingMonthly.filter((snap) => snap.monthKey !== currentMonthKey),
  ];

  const pruned = pruneHistoryToSixMonths({
    monthlyHistory: nextMonthly,
    activityHistory: [entry, ...(prev.activityHistory || [])],
    oxygenLogs: prev.oxygenLogs || [],
    referenceDateIso: today,
    maxMonths: HISTORY_RETENTION_MONTHS,
  });

  const prevMeta = prev.historyRetentionMeta;
  const hadDeletions = pruned.deletedMonths.length > 0 || pruned.deletedEntriesCount > 0;

  return {
    monthlyHistory: pruned.monthlyHistory,
    activityHistory: pruned.activityHistory,
    oxygenLogs: pruned.oxygenLogs,
    historyRetentionMeta: {
      retentionMonths: HISTORY_RETENTION_MONTHS,
      lastPrunedAt: hadDeletions
        ? new Date().toISOString()
        : prevMeta?.lastPrunedAt || new Date().toISOString(),
      lastDeletedMonths: hadDeletions
        ? pruned.deletedMonths
        : prevMeta?.lastDeletedMonths || [],
      lastDeletedEntriesCount: hadDeletions
        ? pruned.deletedEntriesCount
        : prevMeta?.lastDeletedEntriesCount || 0,
    },
  };
}

function migrateLegacyIvMedsInventory(
  inventory: InventoryItem[],
  forms: PharmacyFormsState,
  today: string,
  defaultInspector: string
): InventoryItem[] {
  const ivItems = inventory.filter((it) => it.categoryId === 'iv-meds');
  const isLegacyFour =
    ivItems.length === 4 &&
    ivItems.every((it) => ['iv-01', 'iv-02', 'iv-03', 'iv-04'].includes(it.id)) &&
    ivItems.some((it) => it.name.includes('0.9% Normal Saline IV Bag 1000ml'));

  const baseInventory = isLegacyFour
    ? [...inventory.filter((it) => it.categoryId !== 'iv-meds'), ...createInitialIvMedsItems(today)]
    : inventory;

  return syncPharmacyFormItemsIntoIvMeds(baseInventory, forms, today, defaultInspector);
}

function migrateLegacyProcedureTrolleyInventory(
  inventory: InventoryItem[],
  today: string
): InventoryItem[] {
  const ptItems = inventory.filter((it) => it.categoryId === 'procedure-trolley');
  const isLegacyThree =
    ptItems.length === 3 &&
    ptItems.every((it) => ['pt-01', 'pt-02', 'pt-03'].includes(it.id)) &&
    ptItems.some((it) => it.name.includes('Triple-Lumen Central Venous Catheter Kit'));

  if (!isLegacyThree) return inventory;

  const nonPt = inventory.filter((it) => it.categoryId !== 'procedure-trolley');
  return [...nonPt, ...createInitialProcedureTrolleyItems(today)];
}

function migrateLegacyPrepRoomInventory(
  inventory: InventoryItem[],
  today: string
): InventoryItem[] {
  const prItems = inventory.filter((it) => it.categoryId === 'prep-room');
  const isLegacyFour =
    prItems.length === 4 &&
    prItems.every((it) => ['pr-01', 'pr-02', 'pr-03', 'pr-04'].includes(it.id)) &&
    prItems.some((it) => it.name.includes('Sterile Water for Injection 100ml'));

  if (!isLegacyFour) return inventory;

  const nonPr = inventory.filter((it) => it.categoryId !== 'prep-room');
  return [...nonPr, ...createInitialPrepRoomItems(today)];
}

function migrateLegacyBloodTrolleyInventory(
  inventory: InventoryItem[],
  today: string
): InventoryItem[] {
  const btItems = inventory.filter((it) => it.categoryId === 'blood-trolley');
  const isLegacyFour =
    btItems.length === 4 &&
    btItems.every((it) => ['bt-01', 'bt-02', 'bt-03', 'bt-04'].includes(it.id)) &&
    btItems.some((it) => it.name.includes('EDTA Purple-Top Vacutainer Tubes 4ml'));

  if (isLegacyFour) {
    const nonBt = inventory.filter((it) => it.categoryId !== 'blood-trolley');
    return [...nonBt, ...createInitialBloodTrolleyItems(today)];
  }

  const hasSdItems = btItems.some((it) => it.unit === 'SD' || it.id.startsWith('bt-sd-'));
  if (btItems.length > 0 && !hasSdItems) {
    return [...inventory, ...createInitialBloodTrolleySdItems(today)];
  }

  return inventory;
}

function migrateLegacyEquipmentInventory(
  inventory: InventoryItem[],
  today: string
): InventoryItem[] {
  const eqItems = inventory.filter((it) => it.categoryId === 'equipment');
  const isLegacySix =
    eqItems.length === 6 &&
    eqItems.every((it) => ['eq-01', 'eq-02', 'eq-03', 'eq-04', 'eq-05', 'eq-06'].includes(it.id)) &&
    eqItems.some((it) => it.name.includes('Philips IntelliVue MX550'));

  if (!isLegacySix) return inventory;

  const nonEq = inventory.filter((it) => it.categoryId !== 'equipment');
  return [...nonEq, ...createInitialEquipmentItems(today)];
}

function migrateLegacyOxygenCylinders(
  cylinders: OxygenCylinder[] | undefined,
  today: string
): OxygenCylinder[] {
  if (!Array.isArray(cylinders) || cylinders.length === 0) {
    return createInitialOfficialCylinders(today);
  }
  const isLegacyFive =
    cylinders.length === 5 &&
    cylinders.every((c) => ['ox-01', 'ox-02', 'ox-03', 'ox-04', 'ox-05'].includes(c.id)) &&
    cylinders.some((c) => c.cylinderCode === 'O2-CCU-E01');

  if (isLegacyFive) {
    return createInitialOfficialCylinders(today);
  }

  return cylinders.map((c) => ({
    ...c,
    sizeLiters:
      c.sizeLiters ?? (c.size === 'H/J-Cylinder (Backup)' ? 1000 : 500),
    dateOfFilling: c.dateOfFilling ?? '',
    typeOfGas: c.typeOfGas ?? 'OXYGEN',
    cylinderType: c.cylinderType ?? 'Aluminium',
    conditionStatus: c.conditionStatus ?? 'GOOD/ green',
    spareAvailable: c.spareAvailable ?? true,
  }));
}

function hydrateCylinderSchedule(
  raw: CylinderMonthlySchedule | undefined,
  today: string
): CylinderMonthlySchedule {
  const base = createInitialCylinderSchedule(today);
  if (!raw || typeof raw !== 'object') return base;
  const month =
    Number.isFinite(raw.month) && raw.month >= 1 && raw.month <= 12 ? raw.month : base.month;
  const year =
    Number.isFinite(raw.year) && raw.year >= 2020 && raw.year <= 2099 ? raw.year : base.year;
  const checkDayOfWeek =
    raw.checkDayOfWeek >= 0 && raw.checkDayOfWeek <= 6
      ? raw.checkDayOfWeek
      : base.checkDayOfWeek;
  const recomputedWeeks = buildCylinderWeeksForMonth(
    year,
    month,
    checkDayOfWeek,
    Array.isArray(raw.weeks) ? raw.weeks : undefined
  );
  // Preserve manual date overrides if the stored week matches the same month & year
  const weeks = recomputedWeeks.map((wk) => {
    const prev = raw.weeks?.find((pw) => pw.weekNumber === wk.weekNumber);
    if (
      prev?.checkDate &&
      prev.checkDate.startsWith(`${year}-${String(month).padStart(2, '0')}-`) &&
      raw.month === month &&
      raw.year === year &&
      raw.checkDayOfWeek === checkDayOfWeek
    ) {
      return { ...wk, checkDate: prev.checkDate };
    }
    return wk;
  });

  return {
    wardLocation: raw.wardLocation?.trim() || base.wardLocation,
    month,
    year,
    checkDayOfWeek,
    weeks,
  };
}

function hydrateIvMedsAuditMeta(
  raw: IvMedsAuditMeta | undefined,
  today: string
): IvMedsAuditMeta {
  const base = createInitialIvMedsAuditMeta(today);
  if (!raw) return base;
  const monthParts = (raw.monthYear || '').trim().split(/\s+/);
  const derivedYear =
    monthParts.length > 1 && /^\d{4}$/.test(monthParts[monthParts.length - 1])
      ? monthParts[monthParts.length - 1]
      : '';
  const derivedMonth = derivedYear
    ? monthParts.slice(0, -1).join(' ')
    : monthParts.join(' ');
  const month = raw.month !== undefined ? raw.month : derivedMonth || base.month || '';
  const year = raw.year !== undefined ? raw.year : derivedYear || base.year || '';
  const combined = [month.trim(), year.trim()].filter(Boolean).join(' ');
  return {
    wardNumber: raw.wardNumber ?? base.wardNumber ?? '',
    month,
    year,
    monthYear: combined || raw.monthYear || base.monthYear,
    staffAssignments: [],
    notes: raw.notes ?? base.notes,
  };
}

function hydrateSectionMeta(
  raw: Record<string, SectionPeriodMeta> | undefined,
  today: string
): Record<string, SectionPeriodMeta> {
  const base = createInitialSectionMeta(today);
  if (!raw || typeof raw !== 'object') return base;
  const merged: Record<string, SectionPeriodMeta> = { ...base };
  for (const [key, val] of Object.entries(raw)) {
    if (val && typeof val === 'object') {
      const def = createDefaultSectionPeriodMeta(today);
      merged[key] = {
        wardNumber:
          key === 'blood-trolley'
            ? val.wardNumber === '208 CCU'
              ? '208'
              : val.wardNumber || '208'
            : val.wardNumber ?? def.wardNumber,
        month: val.month ?? def.month,
        year: val.year ?? def.year,
        staffName: '',
        signature: '',
        date: val.date,
        comments:
          key === 'prep-room'
            ? val.comments ?? DEFAULT_PREP_ROOM_CCU_COMMENTS
            : val.comments,
        staffAssignments: [],
      };
    }
  }
  return merged;
}

function hydrateEnvironmentalRoundMeta(
  raw: EnvironmentalRoundMeta | undefined,
  today: string
): EnvironmentalRoundMeta {
  const base = createInitialEnvironmentalRoundMeta(today);
  if (!raw || typeof raw !== 'object') return base;
  return {
    departmentInspected: raw.departmentInspected ?? base.departmentInspected,
    inspectionDateMonth: raw.inspectionDateMonth ?? base.inspectionDateMonth,
    managerHead: raw.managerHead ?? base.managerHead,
    groupComments: {
      ...base.groupComments,
      ...(raw.groupComments && typeof raw.groupComments === 'object' ? raw.groupComments : {}),
    },
    followUpTableHeader: raw.followUpTableHeader ?? base.followUpTableHeader,
    followUpRows: Array.isArray(raw.followUpRows) ? raw.followUpRows : base.followUpRows,
    followUpFooterNote: raw.followUpFooterNote ?? base.followUpFooterNote,
    staffAssignments: [],
  };
}

function syncAssignedStaffFromAnnualPlan(store: WardStoreData): WardStoreData {
  const today = getTodayIso();
  const currentYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const currentMonth = Number(today.slice(5, 7)) || new Date().getMonth() + 1;
  const accessControl = store.accessControl || createInitialAccessControl();
  const activeStaffMap = new Map(
    accessControl.staffMembers
      .filter((member) => member.status === 'active')
      .map((member) => [member.id, member])
  );
  const monthPlan = accessControl.annualPlan?.[currentYear]?.[currentMonth] || {};

  const getAssignedMembers = (moduleKey: string) => {
    const rawIds = Array.isArray(monthPlan[moduleKey]) ? monthPlan[moduleKey] : [];
    const seen = new Set<string>();
    const members: typeof accessControl.staffMembers = [];
    for (const id of rawIds) {
      if (seen.has(id)) continue;
      const member = activeStaffMap.get(id);
      if (member) {
        seen.add(id);
        members.push(member);
      }
      if (members.length >= MAX_STAFF_PER_TASK) break;
    }
    return members;
  };

  const toSectionAssignments = (moduleKey: string) =>
    getAssignedMembers(moduleKey).map((member) => ({
      id: `${moduleKey}-${member.id}`,
      staffName: member.name,
      role: '',
      assignedSections: '',
      checkedDate: '',
      signature: '',
    }));

  const categories = [...CORE_CATEGORIES, ...(store.customCategories || [])];
  const nextSectionMeta: Record<string, SectionPeriodMeta> = {
    ...(store.sectionMeta || createInitialSectionMeta(today)),
  };

  for (const cat of categories) {
    if (cat.id === 'iv-meds') continue;
    const moduleKey = `inv:${cat.id}`;
    const staffAssignments = toSectionAssignments(moduleKey);
    const existing = nextSectionMeta[cat.id] || createDefaultSectionPeriodMeta(today);
    nextSectionMeta[cat.id] = {
      ...existing,
      staffName: staffAssignments.map((s) => s.staffName).join(', '),
      signature: '',
      staffAssignments,
    };
  }

  const envStaffAssignments = toSectionAssignments('environmental');
  const existingEnvSection = nextSectionMeta.environmental || createDefaultSectionPeriodMeta(today);
  nextSectionMeta.environmental = {
    ...existingEnvSection,
    staffName: envStaffAssignments.map((s) => s.staffName).join(', '),
    signature: '',
    staffAssignments: envStaffAssignments,
  };

  const ivMembers = getAssignedMembers('inv:iv-meds');
  const baseIvMeta = store.ivMedsAuditMeta || createInitialIvMedsAuditMeta(today);
  const nextIvMedsAuditMeta: IvMedsAuditMeta = {
    ...baseIvMeta,
    staffAssignments: ivMembers.map((member) => ({
      id: `ivm-${member.id}`,
      staffName: member.name,
      role: '',
      assignedLists: '',
      checkedDate: '',
      signature: '',
    })),
  };

  const baseEnvMeta = store.environmentalRoundMeta || createInitialEnvironmentalRoundMeta(today);
  const nextEnvironmentalRoundMeta: EnvironmentalRoundMeta = {
    ...baseEnvMeta,
    staffAssignments: envStaffAssignments,
  };

  const transferBagStaffNames = getAssignedMembers('inv:transfer-bag')
    .map((m) => m.name)
    .join(', ');
  const baseTransferMeta = store.transferBagMeta || createInitialTransferBagMeta(today);
  const nextTransferBagMeta = {
    ...baseTransferMeta,
    checkedBy: transferBagStaffNames,
  };

  const LEGACY_SUGGESTED_NAMES = new Set([
    'RN Sara Al-Mansoor',
    'RN Nadia Omar',
    'RN Khalid Hassan',
    'RN Tariq Youssef',
    'RN Fatima Al-Doseri',
  ]);

  const assignedNamesByCategory = new Map<string, Set<string>>();
  const primaryAssignedByCategory = new Map<string, string>();
  for (const cat of categories) {
    const members = getAssignedMembers(`inv:${cat.id}`);
    assignedNamesByCategory.set(
      cat.id,
      new Set(members.map((m) => m.name))
    );
    primaryAssignedByCategory.set(cat.id, members[0]?.name || '');
  }

  let inventoryChanged = false;
  const nextInventory = store.inventory.map((item) => {
    const checker = (item.lastCheckedBy || '').trim();
    if (!checker || !LEGACY_SUGGESTED_NAMES.has(checker)) return item;
    const assignedSet = assignedNamesByCategory.get(item.categoryId);
    if (assignedSet?.has(checker)) return item;
    inventoryChanged = true;
    return {
      ...item,
      lastCheckedBy: primaryAssignedByCategory.get(item.categoryId) || '',
    };
  });

  const envAssignedMembers = getAssignedMembers('environmental');
  const envAssignedSet = new Set(envAssignedMembers.map((m) => m.name));
  const envPrimaryAssigned = envAssignedMembers[0]?.name || '';
  let envChecksChanged = false;
  const nextEnvironmentalChecks = (store.environmentalChecks || []).map((chk) => {
    const insp = (chk.inspector || '').trim();
    if (!insp || !LEGACY_SUGGESTED_NAMES.has(insp) || envAssignedSet.has(insp)) {
      return chk;
    }
    envChecksChanged = true;
    return {
      ...chk,
      inspector: envPrimaryAssigned,
    };
  });

  return {
    ...store,
    ...(inventoryChanged ? { inventory: nextInventory } : {}),
    ...(envChecksChanged ? { environmentalChecks: nextEnvironmentalChecks } : {}),
    sectionMeta: nextSectionMeta,
    ivMedsAuditMeta: nextIvMedsAuditMeta,
    environmentalRoundMeta: nextEnvironmentalRoundMeta,
    transferBagMeta: nextTransferBagMeta,
  };
}

const SYNC_CHANNEL_NAME = 'wardcare_schedule_sync_v1';

function hydrateParsedStore(
  parsed: WardStoreData,
  preserveActiveProfileId?: string
): WardStoreData | null {
  if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.inventory)) {
    return null;
  }
  const initial = createInitialWardData();
  const hydratedCrashCarts =
    Array.isArray(parsed.crashCarts) && parsed.crashCarts.length > 0
      ? parsed.crashCarts
      : initial.crashCarts;
  const baseForms = createInitialPharmacyForms();
  const rawPharmacyForms = parsed.pharmacyForms
    ? {
        ...baseForms,
        ...parsed.pharmacyForms,
        weeklyForms: {
          ...baseForms.weeklyForms,
          ...(parsed.pharmacyForms.weeklyForms || {}),
        },
        requestForm: {
          ...baseForms.requestForm,
          ...(parsed.pharmacyForms.requestForm || {}),
        },
        customRequestCatalogItems: Array.isArray(
          parsed.pharmacyForms.customRequestCatalogItems
        )
          ? parsed.pharmacyForms.customRequestCatalogItems
          : [],
      }
    : initial.pharmacyForms;
  const today = getTodayIso();
  const hydratedForms = syncNearExpiryInPharmacyForms(rawPharmacyForms, hydratedCrashCarts);
  const migratedInventory = migrateLegacyEquipmentInventory(
    migrateLegacyBloodTrolleyInventory(
      migrateLegacyPrepRoomInventory(
        migrateLegacyProcedureTrolleyInventory(
          migrateLegacyIvMedsInventory(
            migrateLegacyStoreInventory(
              migrateLegacyTransferBagInventory(parsed.inventory),
              today
            ),
            hydratedForms,
            today,
            parsed.defaultInspector || initial.defaultInspector
          ),
          today
        ),
        today
      ),
      today
    ),
    today
  );
  const rawEqLogs = Array.isArray(parsed.equipmentMaintenanceLogs)
    ? parsed.equipmentMaintenanceLogs
    : createInitialEquipmentMaintenanceLogs(today);
  const syncedEquip = syncMaintenanceTicketsFromEquipmentLogs(
    rawEqLogs,
    Array.isArray(parsed.maintenanceTickets)
      ? parsed.maintenanceTickets
      : initial.maintenanceTickets,
    parsed.defaultInspector || initial.defaultInspector,
    today
  );
  const rawAccessForHydration =
    preserveActiveProfileId !== undefined && parsed.accessControl
      ? {
          ...parsed.accessControl,
          activeProfileId: preserveActiveProfileId,
        }
      : parsed.accessControl;
  const forceSignedOut = preserveActiveProfileId === undefined;
  const hydratedBase: WardStoreData = {
    ...initial,
    ...parsed,
    storeRooms: hydrateStoreRooms(parsed.storeRooms),
    accessControl: hydrateAccessControl(rawAccessForHydration, forceSignedOut),
    inventory: migratedInventory,
    environmentalChecks: migrateLegacyEnvironmentalChecks(parsed.environmentalChecks, today),
    environmentalRoundMeta: hydrateEnvironmentalRoundMeta(
      parsed.environmentalRoundMeta,
      today
    ),
    equipmentMaintenanceLogs: syncedEquip.equipmentLogs,
    maintenanceTickets: syncedEquip.maintenanceTickets,
    oxygenCylinders: migrateLegacyOxygenCylinders(parsed.oxygenCylinders, today),
    cylinderSchedule: hydrateCylinderSchedule(parsed.cylinderSchedule, today),
    crashCarts: hydratedCrashCarts,
    pharmacyForms: hydratedForms,
    transferBagMeta: {
      ...createInitialTransferBagMeta(today),
      ...(parsed.transferBagMeta || {}),
    },
    ivMedsAuditMeta: hydrateIvMedsAuditMeta(parsed.ivMedsAuditMeta, today),
    sectionMeta: hydrateSectionMeta(parsed.sectionMeta, today),
  };
  const syncedWithPlan = syncAssignedStaffFromAnnualPlan(hydratedBase);
  const normalizedStore = normalizeStoreDates(syncedWithPlan);
  return {
    ...normalizedStore,
    ...hydrateAndPruneHistory(normalizedStore, today),
  };
}

function normalizeStoreDates(store: WardStoreData): WardStoreData {
  const normalizeMonthField = (rawMonth: string | undefined): string =>
    autoCorrectDateInput(rawMonth || '', 'month-only');
  const normalizeYearField = (rawYear: string | undefined): string =>
    autoCorrectDateInput(rawYear || '', 'year-only');

  const nextCrashCarts = (store.crashCarts || []).map((cart) => ({
    ...cart,
    checkDate: autoCorrectDateInput(cart.checkDate, 'date'),
    nextDueDate: autoCorrectDateInput(cart.nextDueDate, 'date'),
    pharmacistDate: autoCorrectDateInput(cart.pharmacistDate, 'date'),
    biomedDate: autoCorrectDateInput(cart.biomedDate, 'date'),
    qualityNurseDate: autoCorrectDateInput(cart.qualityNurseDate, 'date'),
    items: cart.items.map((it) => ({
      ...it,
      slots: it.slots.map((s) => autoCorrectDateInput(s, 'multi-text')),
    })),
  }));

  const nextInventory = (store.inventory || []).map((it) =>
    it.expiryDisplay !== undefined
      ? { ...it, expiryDisplay: autoCorrectDateInput(it.expiryDisplay, 'multi-text') }
      : it
  );

  const nextCylinders = (store.oxygenCylinders || []).map((cyl) =>
    cyl.dateOfFilling
      ? { ...cyl, dateOfFilling: autoCorrectDateInput(cyl.dateOfFilling, 'date-or-month') }
      : cyl
  );

  const nextCylinderSchedule = store.cylinderSchedule
    ? {
        ...store.cylinderSchedule,
        weeks: store.cylinderSchedule.weeks.map((wk) => {
          const nextRecords: Record<string, CylinderWeekRowRecord> = {};
          for (const [cylId, rec] of Object.entries(wk.records || {})) {
            nextRecords[cylId] = rec.date
              ? { ...rec, date: autoCorrectDateInput(rec.date, 'date') }
              : rec;
          }
          return { ...wk, records: nextRecords };
        }),
      }
    : store.cylinderSchedule;

  const nextEnvMeta = store.environmentalRoundMeta
    ? {
        ...store.environmentalRoundMeta,
        inspectionDateMonth: autoCorrectDateInput(
          store.environmentalRoundMeta.inspectionDateMonth,
          'month-year'
        ),
        followUpRows: (store.environmentalRoundMeta.followUpRows || []).map((r) => ({
          ...r,
          date: autoCorrectDateInput(r.date, 'date'),
          dateCompleted: autoCorrectDateInput(r.dateCompleted, 'date'),
        })),
      }
    : store.environmentalRoundMeta;

  const nextTransferBagMeta = store.transferBagMeta
    ? {
        ...store.transferBagMeta,
        month: normalizeMonthField(store.transferBagMeta.month),
        year: normalizeYearField(store.transferBagMeta.year),
        date: autoCorrectDateInput(store.transferBagMeta.date, 'date'),
      }
    : store.transferBagMeta;

  const nextIvMedsAuditMeta = store.ivMedsAuditMeta
    ? (() => {
        const nm = normalizeMonthField(store.ivMedsAuditMeta.month);
        const ny = normalizeYearField(store.ivMedsAuditMeta.year);
        return {
          ...store.ivMedsAuditMeta,
          month: nm,
          year: ny,
          monthYear:
            nm && ny
              ? `${nm}/${ny}`
              : autoCorrectDateInput(store.ivMedsAuditMeta.monthYear, 'month-year'),
        };
      })()
    : store.ivMedsAuditMeta;

  const nextSectionMeta = store.sectionMeta
    ? Object.fromEntries(
        Object.entries(store.sectionMeta).map(([key, meta]) => [
          key,
          {
            ...meta,
            month: normalizeMonthField(meta.month),
            year: normalizeYearField(meta.year),
          },
        ])
      )
    : store.sectionMeta;

  const pf = store.pharmacyForms;
  const normalizeWeeklyForm = (wf: WeeklyStockChecklistForm): WeeklyStockChecklistForm => ({
    ...wf,
    month: autoCorrectDateInput(wf.month, 'month-year'),
    weekDates: wf.weekDates.map((d) => autoCorrectDateInput(d, 'date')),
    rows: wf.rows.map((r) => ({
      ...r,
      checks: r.checks.map((c) => ({
        ...c,
        expDate: autoCorrectDateInput(c.expDate, 'multi-text'),
      })),
    })),
  });
  const nextPharmacyForms = pf
    ? {
        ...pf,
        cad: {
          ...pf.cad,
          month: autoCorrectDateInput(pf.cad.month, 'month-year'),
          dayDates: pf.cad.dayDates.map((d) => autoCorrectDateInput(d, 'date')),
          rows: pf.cad.rows.map((r) => ({
            ...r,
            expiryDate: autoCorrectDateInput(r.expiryDate, 'multi-text'),
            ...(Array.isArray(r.extraExpiryDates)
              ? {
                  extraExpiryDates: r.extraExpiryDates.map((d) =>
                    autoCorrectDateInput(d, 'multi-text')
                  ),
                }
              : {}),
          })),
        },
        weeklyForms: {
          'high-alert': normalizeWeeklyForm(pf.weeklyForms['high-alert']),
          'near-expiry': normalizeWeeklyForm(pf.weeklyForms['near-expiry']),
          refrigerator: normalizeWeeklyForm(pf.weeklyForms.refrigerator),
          'stock-meds': normalizeWeeklyForm(pf.weeklyForms['stock-meds']),
          'iv-fluids-lotions': normalizeWeeklyForm(pf.weeklyForms['iv-fluids-lotions']),
        },
        monthlyStore: {
          ...pf.monthlyStore,
          monthYear: autoCorrectDateInput(pf.monthlyStore.monthYear, 'month-year'),
          date: autoCorrectDateInput(pf.monthlyStore.date, 'date'),
          rows: pf.monthlyStore.rows.map((r) => ({
            ...r,
            expiryDate1: autoCorrectDateInput(r.expiryDate1, 'multi-text'),
            expiryDate2: autoCorrectDateInput(r.expiryDate2, 'multi-text'),
          })),
        },
        requestForm: {
          ...pf.requestForm,
          requestDate: autoCorrectDateInput(pf.requestForm.requestDate, 'date'),
          preparationDate: autoCorrectDateInput(pf.requestForm.preparationDate, 'date'),
          receivingDate: autoCorrectDateInput(pf.requestForm.receivingDate, 'date'),
          rows: pf.requestForm.rows.map((r) => ({
            ...r,
            expiryDate: autoCorrectDateInput(r.expiryDate, 'multi-text'),
          })),
        },
      }
    : pf;

  return {
    ...store,
    crashCarts: nextCrashCarts,
    inventory: nextInventory,
    oxygenCylinders: nextCylinders,
    cylinderSchedule: nextCylinderSchedule,
    environmentalRoundMeta: nextEnvMeta,
    transferBagMeta: nextTransferBagMeta,
    ivMedsAuditMeta: nextIvMedsAuditMeta,
    sectionMeta: nextSectionMeta,
    pharmacyForms: nextPharmacyForms,
  };
}

function loadInitialStore(): WardStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WardStoreData;
      const hydrated = hydrateParsedStore(parsed);
      if (hydrated) return hydrated;
    }
  } catch {
    // Fallback to initial seed data if localStorage is unavailable or malformed
  }
  const initialFresh = createInitialWardData();
  const todayFresh = getTodayIso();
  const syncedFresh = syncMaintenanceTicketsFromEquipmentLogs(
    initialFresh.equipmentMaintenanceLogs || [],
    initialFresh.maintenanceTickets,
    initialFresh.defaultInspector,
    todayFresh
  );
  return normalizeStoreDates(
    syncAssignedStaffFromAnnualPlan({
      ...initialFresh,
      equipmentMaintenanceLogs: syncedFresh.equipmentLogs,
      maintenanceTickets: syncedFresh.maintenanceTickets,
    })
  );
}

function serializeStoreForPersistence(store: WardStoreData): string {
  const persistedAccess = store.accessControl
    ? {
        ...store.accessControl,
        // Never persist any signed-in user session across window close/reopen
        activeProfileId: '',
      }
    : undefined;
  return JSON.stringify({ ...store, accessControl: persistedAccess });
}

function refreshCurrentMonthSnapshotIfNeeded(
  prev: WardStoreData,
  next: WardStoreData
): WardStoreData {
  const operationalChanged =
    next.tasks !== prev.tasks ||
    next.inventory !== prev.inventory ||
    next.crashCarts !== prev.crashCarts ||
    next.environmentalChecks !== prev.environmentalChecks ||
    next.oxygenCylinders !== prev.oxygenCylinders ||
    next.maintenanceTickets !== prev.maintenanceTickets ||
    next.customCategories !== prev.customCategories ||
    next.wardName !== prev.wardName;

  if (!operationalChanged || next.monthlyHistory !== prev.monthlyHistory) {
    return next;
  }

  const today = getTodayIso();
  const currentMonthKey = getMonthKey(today);
  const categories = [...CORE_CATEGORIES, ...(next.customCategories || [])];
  const existingMonthly = Array.isArray(next.monthlyHistory) ? next.monthlyHistory : [];
  const existingCurrent = existingMonthly.find((s) => s.monthKey === currentMonthKey);
  const actor = existingCurrent?.savedBy || next.defaultInspector || 'Ward Admin';
  const updatedCurrentSnap = buildMonthlySnapshot(
    next,
    categories,
    currentMonthKey,
    actor,
    today,
    existingCurrent ? existingCurrent.autoSaved !== false : true
  );

  return {
    ...next,
    monthlyHistory: [
      updatedCurrentSnap,
      ...existingMonthly.filter((s) => s.monthKey !== currentMonthKey),
    ],
  };
}

export function useWardStore() {
  const [data, setRawData] = useState<WardStoreData>(loadInitialStore);
  const dataRef = useRef<WardStoreData>(data);
  dataRef.current = data;
  const lastSerializedRef = useRef<string>('');
  const tabIdRef = useRef<string>(
    `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  );
  const channelRef = useRef<BroadcastChannel | null>(null);

  const persistStoreNow = useCallback((store: WardStoreData, broadcast = true) => {
    try {
      const serialized = serializeStoreForPersistence(store);
      if (serialized === lastSerializedRef.current) return;
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
        lastSerializedRef.current = serialized;
      } catch {
        // Quota fallback: trim older activity log entries and retry so latest edits are never lost
        const compacted: WardStoreData = {
          ...store,
          activityHistory: (store.activityHistory || []).slice(0, 120),
          monthlyHistory: (store.monthlyHistory || []).map((snap, idx) =>
            idx === 0
              ? snap
              : {
                  ...snap,
                  details: {
                    ...snap.details,
                    inventoryAlerts: snap.details.inventoryAlerts.slice(0, 80),
                  },
                }
          ),
        };
        const compactSerialized = serializeStoreForPersistence(compacted);
        localStorage.setItem(STORAGE_KEY, compactSerialized);
        lastSerializedRef.current = compactSerialized;
      }
      if (broadcast && channelRef.current) {
        try {
          channelRef.current.postMessage({
            type: 'store-updated',
            tabId: tabIdRef.current,
          });
        } catch {
          // Ignore channel postMessage errors
        }
      }
    } catch {
      // Ignore storage unavailability cleanly
    }
  }, []);

  const syncFromStorage = useCallback((): WardStoreData => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw || raw === lastSerializedRef.current) return dataRef.current;
      const parsed = JSON.parse(raw) as WardStoreData;
      const currentProfileId = dataRef.current.accessControl?.activeProfileId || '';
      const hydrated = hydrateParsedStore(parsed, currentProfileId);
      if (!hydrated) return dataRef.current;
      lastSerializedRef.current = raw;
      dataRef.current = hydrated;
      setRawData(hydrated);
      return hydrated;
    } catch {
      // Ignore malformed external storage payloads
      return dataRef.current;
    }
  }, []);

  // Synchronous save-through setter: guarantees every change is saved immediately and history stays current
  const setData = useCallback(
    (updater: WardStoreData | ((prev: WardStoreData) => WardStoreData)) => {
      const prev = dataRef.current;
      const candidate =
        typeof updater === 'function'
          ? (updater as (p: WardStoreData) => WardStoreData)(prev)
          : updater;
      if (candidate === prev) return;
      const withSyncedStaff =
        candidate.accessControl !== prev.accessControl ||
        candidate.customCategories !== prev.customCategories
          ? syncAssignedStaffFromAnnualPlan(candidate)
          : candidate;
      const finalized = refreshCurrentMonthSnapshotIfNeeded(prev, withSyncedStaff);
      dataRef.current = finalized;
      persistStoreNow(finalized, true);
      setRawData(finalized);
    },
    [persistStoreNow]
  );

  // Initial persistence on mount + live cross-tab / window-focus synchronization + unload flush
  useEffect(() => {
    persistStoreNow(dataRef.current, false);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = (evt: MessageEvent) => {
          if (evt.data?.type === 'store-updated' && evt.data?.tabId !== tabIdRef.current) {
            syncFromStorage();
          }
        };
        channelRef.current = channel;
      } catch {
        channelRef.current = null;
      }
    }

    const handleStorage = (evt: StorageEvent) => {
      if (evt.key === STORAGE_KEY || evt.key === null) {
        syncFromStorage();
      }
    };

    const handleFocus = () => {
      syncFromStorage();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncFromStorage();
      }
    };

    const handleWindowClose = () => {
      persistStoreNow(dataRef.current, false);
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('pagehide', handleWindowClose);
    window.addEventListener('beforeunload', handleWindowClose);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('pagehide', handleWindowClose);
      window.removeEventListener('beforeunload', handleWindowClose);
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
    };
  }, [persistStoreNow, syncFromStorage]);

  const setDefaultInspector = (name: string) => {
    setData((prev) => ({ ...prev, defaultInspector: name }));
  };

  const setWardName = (name: string) => {
    setData((prev) => ({ ...prev, wardName: name }));
  };

  // --- Schedule Tasks ---
  const completeTaskAndAdvance = (
    taskId: string,
    inspector: string,
    outcome: 'completed' | 'follow-up',
    notes?: string
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const targetTask = prev.tasks.find((t) => t.id === taskId);
      const nextTasks = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        if (outcome === 'completed') {
          const nextDue =
            t.frequency === 'weekly' ? addDaysIso(today, 7) : addMonthsIso(today, 1);
          return {
            ...t,
            status: 'completed' as const,
            lastCompletedDate: today,
            lastInspector: inspector || prev.defaultInspector,
            dueDate: nextDue,
            notes: notes !== undefined ? notes : t.notes,
          };
        }
        return {
          ...t,
          status: 'follow-up' as const,
          lastInspector: inspector || prev.defaultInspector,
          notes: notes !== undefined ? notes : t.notes,
        };
      });
      const updated = { ...prev, tasks: nextTasks };
      const hist = appendHistoryEvent(updated, {
        module: 'Ward Tasks',
        action: outcome === 'completed' ? 'Task Completed' : 'Task Follow-Up Flagged',
        summary: `${targetTask?.title || taskId}${notes ? ` — ${notes}` : ''}`,
        actor: inspector || prev.defaultInspector,
        date: today,
      });
      return { ...updated, ...hist };
    });
  };

  const reopenTask = (taskId: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status: 'pending' } : t)),
    }));
  };

  const addTask = (task: Omit<ScheduleTask, 'id'>) => {
    const newTask: ScheduleTask = {
      ...task,
      id: `tsk-${Date.now().toString(36)}`,
    };
    setData((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
  };

  const deleteTask = (taskId: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  // --- Custom Categories ---
  const addCustomCategory = (label: string, description: string) => {
    const slug =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 36) || `cat-${Date.now().toString(36)}`;
    const newCat: CategoryMeta = {
      id: `custom-${slug}-${Date.now().toString(36).slice(-4)}`,
      label,
      shortLabel: label,
      description: description || 'Custom ward inventory & expiry section.',
      supportsUnitSplit: true,
    };
    setData((prev) => ({
      ...prev,
      customCategories: [...prev.customCategories, newCat],
    }));
    return newCat.id;
  };

  // --- Inventory & Equipment ---
  const addInventoryItem = (item: Omit<InventoryItem, 'id'>) => {
    const newItem: InventoryItem = {
      ...item,
      expiryDisplay:
        item.expiryDisplay !== undefined
          ? autoCorrectDateInput(item.expiryDisplay, 'multi-text')
          : undefined,
      id: `inv-${Date.now().toString(36)}`,
    };
    setData((prev) => ({
      ...prev,
      inventory:
        item.categoryId === 'transfer-bag' ||
        item.categoryId === 'iv-meds' ||
        item.categoryId === 'procedure-trolley' ||
        item.categoryId === 'prep-room' ||
        item.categoryId === 'blood-trolley' ||
        item.categoryId === 'store'
          ? [...prev.inventory, newItem]
          : [newItem, ...prev.inventory],
    }));
  };

  const addMultipleInventoryItems = (itemsToAdd: Omit<InventoryItem, 'id'>[]) => {
    if (!itemsToAdd.length) return;
    const stamp = Date.now().toString(36);
    const created: InventoryItem[] = itemsToAdd.map((item, idx) => ({
      ...item,
      expiryDisplay:
        item.expiryDisplay !== undefined
          ? autoCorrectDateInput(item.expiryDisplay, 'multi-text')
          : undefined,
      id: `inv-${stamp}-${idx + 1}`,
    }));
    setData((prev) => ({
      ...prev,
      inventory: [...prev.inventory, ...created],
    }));
  };

  const updateInventoryItem = (itemId: string, patch: Partial<InventoryItem>) => {
    const normalizedPatch: Partial<InventoryItem> =
      patch.expiryDisplay !== undefined
        ? { ...patch, expiryDisplay: autoCorrectDateInput(patch.expiryDisplay, 'multi-text') }
        : patch;
    setData((prev) => ({
      ...prev,
      inventory: prev.inventory.map((it) =>
        it.id === itemId ? { ...it, ...normalizedPatch } : it
      ),
    }));
  };

  const deleteInventoryItem = (itemId: string) => {
    setData((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((it) => it.id !== itemId),
    }));
  };

  const verifyInventoryItem = (itemId: string, inspector: string) => {
    const today = getTodayIso();
    setData((prev) => {
      const target = prev.inventory.find((it) => it.id === itemId);
      const nextInventory = prev.inventory.map((it) =>
        it.id === itemId
          ? {
              ...it,
              lastCheckedDate: today,
              lastCheckedBy: inspector || prev.defaultInspector,
            }
          : it
      );
      const updated = { ...prev, inventory: nextInventory };
      const hist = appendHistoryEvent(updated, {
        module: 'Inventory & Expiry',
        action: 'Item Verified',
        summary: `${target?.name || itemId} (${target?.unit || 'Ward'}) checked & verified.`,
        actor: inspector || prev.defaultInspector,
        date: today,
      });
      return { ...updated, ...hist };
    });
  };

  // --- Medical Equipment Maintenance & Repair Log ---
  const addEquipmentMaintenanceLog = (
    entry: Omit<EquipmentMaintenanceLogEntry, 'id'>,
    syncEquipmentStatus?: EquipmentStatus
  ) => {
    const today = getTodayIso();
    const newEntry: EquipmentMaintenanceLogEntry = {
      ...entry,
      id: `eqm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    };
    setData((prev) => {
      const nextLogs = [newEntry, ...(prev.equipmentMaintenanceLogs || [])];
      const synced = syncMaintenanceTicketsFromEquipmentLogs(
        nextLogs,
        prev.maintenanceTickets,
        prev.defaultInspector,
        today
      );
      return {
        ...prev,
        equipmentMaintenanceLogs: synced.equipmentLogs,
        maintenanceTickets: synced.maintenanceTickets,
        inventory:
          syncEquipmentStatus && entry.equipmentItemId
            ? prev.inventory.map((it) =>
                it.id === entry.equipmentItemId
                  ? { ...it, equipmentStatus: syncEquipmentStatus }
                  : it
              )
            : prev.inventory,
      };
    });
  };

  const updateEquipmentMaintenanceLog = (
    entryId: string,
    patch: Partial<EquipmentMaintenanceLogEntry>,
    syncEquipmentStatus?: EquipmentStatus
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const existing = (prev.equipmentMaintenanceLogs || []).find((e) => e.id === entryId);
      const targetItemId = patch.equipmentItemId ?? existing?.equipmentItemId;
      const updatedLogs = (prev.equipmentMaintenanceLogs || []).map((e) =>
        e.id === entryId ? { ...e, ...patch } : e
      );
      const synced = syncMaintenanceTicketsFromEquipmentLogs(
        updatedLogs,
        prev.maintenanceTickets,
        prev.defaultInspector,
        today
      );
      return {
        ...prev,
        equipmentMaintenanceLogs: synced.equipmentLogs,
        maintenanceTickets: synced.maintenanceTickets,
        inventory:
          syncEquipmentStatus && targetItemId
            ? prev.inventory.map((it) =>
                it.id === targetItemId ? { ...it, equipmentStatus: syncEquipmentStatus } : it
              )
            : prev.inventory,
      };
    });
  };

  const deleteEquipmentMaintenanceLog = (entryId: string) => {
    const today = getTodayIso();
    setData((prev) => {
      const remainingLogs = (prev.equipmentMaintenanceLogs || []).filter(
        (e) => e.id !== entryId
      );
      const synced = syncMaintenanceTicketsFromEquipmentLogs(
        remainingLogs,
        prev.maintenanceTickets,
        prev.defaultInspector,
        today
      );
      return {
        ...prev,
        equipmentMaintenanceLogs: synced.equipmentLogs,
        maintenanceTickets: synced.maintenanceTickets,
      };
    });
  };

  const syncEquipmentToMaintenanceTickets = () => {
    const today = getTodayIso();
    setData((prev) => {
      const synced = syncMaintenanceTicketsFromEquipmentLogs(
        prev.equipmentMaintenanceLogs || [],
        prev.maintenanceTickets,
        prev.defaultInspector,
        today
      );
      return {
        ...prev,
        equipmentMaintenanceLogs: synced.equipmentLogs,
        maintenanceTickets: synced.maintenanceTickets,
      };
    });
  };

  // --- Environmental Round Checklist ---
  const updateEnvironmentalCheck = (
    checkId: string,
    result: RoundCheckResult,
    inspector: string,
    measuredValue?: string,
    notes?: string,
    createTicket?: boolean
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const target = prev.environmentalChecks.find((c) => c.id === checkId);
      let nextTickets = prev.maintenanceTickets;

      if (createTicket && result === 'action-needed' && target) {
        const dept = target.section.includes('Fire')
          ? 'Fire Safety'
          : target.section.includes('Cold Chain')
            ? 'Facilities & HVAC'
            : 'Facilities & HVAC';
        const newTicket: MaintenanceTicket = {
          id: `mnt-${Date.now().toString(36)}`,
          title: `Follow-up: ${target.title}`,
          sourceArea: `Environmental Round (${target.location})`,
          unit: target.location.includes('CCU')
            ? 'CCU'
            : target.location.includes('SD')
              ? 'SD'
              : 'All Units',
          department: dept,
          priority: target.section.includes('Fire') ? 'Urgent' : 'Routine',
          status: 'Open',
          reportedDate: today,
          reportedBy: inspector || prev.defaultInspector,
          targetDate: addDaysIso(today, target.section.includes('Fire') ? 2 : 5),
          resolvedDate: null,
          notes: notes || target.notes || 'Raised from ward environmental round.',
        };
        nextTickets = [newTicket, ...prev.maintenanceTickets];
      }

      return {
        ...prev,
        maintenanceTickets: nextTickets,
        environmentalChecks: prev.environmentalChecks.map((c) =>
          c.id === checkId
            ? {
                ...c,
                result,
                lastCheckedDate: today,
                inspector: inspector || prev.defaultInspector,
                measuredValue: measuredValue !== undefined ? measuredValue : c.measuredValue,
                notes: notes !== undefined ? notes : c.notes,
              }
            : c
        ),
      };
    });
  };

  const addEnvironmentalCheck = (check: Omit<EnvironmentalCheckItem, 'id'>) => {
    const newCheck: EnvironmentalCheckItem = {
      ...check,
      id: `env-${Date.now().toString(36)}`,
    };
    setData((prev) => ({
      ...prev,
      environmentalChecks: [...prev.environmentalChecks, newCheck],
    }));
  };

  const setEnvironmentalResponse = (
    checkId: string,
    response: EnvironmentalResponse,
    inspector?: string,
    notes?: string
  ) => {
    const today = getTodayIso();
    setData((prev) => ({
      ...prev,
      environmentalChecks: prev.environmentalChecks.map((c) =>
        c.id === checkId
          ? {
              ...c,
              response,
              result: responseToResult(response),
              measuredValue: response.toUpperCase(),
              lastCheckedDate: today,
              inspector: inspector || prev.defaultInspector,
              notes: notes !== undefined ? notes : c.notes,
            }
          : c
      ),
    }));
  };

  const setEnvironmentalGroupResponse = (groupId: string, response: EnvironmentalResponse) => {
    const today = getTodayIso();
    setData((prev) => ({
      ...prev,
      environmentalChecks: prev.environmentalChecks.map((c) =>
        c.groupId === groupId
          ? {
              ...c,
              response,
              result: responseToResult(response),
              measuredValue: response.toUpperCase(),
              lastCheckedDate: today,
              inspector: prev.defaultInspector,
            }
          : c
      ),
    }));
  };

  const deleteEnvironmentalCheck = (checkId: string) => {
    setData((prev) => ({
      ...prev,
      environmentalChecks: prev.environmentalChecks.filter((c) => c.id !== checkId),
    }));
  };

  const updateEnvironmentalRoundMeta = (patch: Partial<EnvironmentalRoundMeta>) => {
    const today = getTodayIso();
    setData((prev) => {
      const current = hydrateEnvironmentalRoundMeta(prev.environmentalRoundMeta, today);
      return {
        ...prev,
        environmentalRoundMeta: {
          ...current,
          ...patch,
          groupComments: patch.groupComments
            ? { ...current.groupComments, ...patch.groupComments }
            : current.groupComments,
        },
      };
    });
  };

  // --- Maintenance Follow-Up Tickets ---
  const addMaintenanceTicket = (
    ticket: Omit<MaintenanceTicket, 'id'>,
    syncOptions?: boolean | AddMaintenanceTicketSyncOptions
  ) => {
    const today = getTodayIso();
    const opts: AddMaintenanceTicketSyncOptions =
      typeof syncOptions === 'boolean'
        ? { syncToEnvironmentalLog: syncOptions }
        : syncOptions || {};

    const ticketId = `mnt-${Date.now().toString(36)}`;
    let linkedFollowUpId: string | undefined;
    let linkedEquipmentLogId: string | undefined;

    setData((prev) => {
      let nextEqLogs = prev.equipmentMaintenanceLogs || [];
      let nextInventory = prev.inventory;
      let nextEnvMeta = prev.environmentalRoundMeta;

      if (opts.syncToEquipmentLog) {
        const newLogId = `eqm-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 5)}`;
        linkedEquipmentLogId = newLogId;
        const unitNormalized: EquipmentMaintenanceLogEntry['unit'] =
          ticket.unit === 'CCU' || ticket.unit === 'SD' || ticket.unit === 'General Ward'
            ? ticket.unit
            : 'CCU';
        const newEqLog: EquipmentMaintenanceLogEntry = {
          id: newLogId,
          equipmentItemId: opts.equipmentItemId || undefined,
          equipmentName: opts.equipmentName?.trim() || ticket.title,
          tableName: opts.tableName?.trim() || 'Table 9 - Others',
          mohNumber: opts.mohNumber?.trim() || '—',
          unit: unitNormalized,
          issueDescription: ticket.title,
          reportedDate: ticket.reportedDate || today,
          reportedBy: ticket.reportedBy || prev.defaultInspector,
          workOrderNo: opts.workOrderNo?.trim() || '',
          serviceDepartment: mapTicketDeptToServiceDept(ticket.department),
          actionTaken: ticket.notes?.trim() || '',
          status: mapTicketStatusToEquipmentLogStatus(ticket.status),
          resolvedDate: ticket.resolvedDate,
          verifiedBy: ticket.status === 'Resolved' ? prev.defaultInspector : '',
          linkedTicketId: ticketId,
        };
        nextEqLogs = [newEqLog, ...nextEqLogs];

        if (opts.equipmentItemId) {
          nextInventory = prev.inventory.map((it) =>
            it.id === opts.equipmentItemId
              ? {
                  ...it,
                  equipmentStatus:
                    ticket.status === 'Resolved' ? 'Operational' : 'Under Maintenance',
                }
              : it
          );
        }
      }

      if (opts.syncToEnvironmentalLog) {
        const envMeta = hydrateEnvironmentalRoundMeta(prev.environmentalRoundMeta, today);
        const newRowId = `ghfu-${Date.now().toString(36)}`;
        linkedFollowUpId = newRowId;
        nextEnvMeta = {
          ...envMeta,
          followUpRows: [
            ...envMeta.followUpRows,
            {
              id: newRowId,
              issue: ticket.title,
              date: isoToSlashDate(ticket.reportedDate || today),
              responsibleDept: ticket.department,
              workOrderSubmitted: ticket.status !== 'Open',
              dateCompleted:
                ticket.status === 'Resolved' ? isoToSlashDate(today) : 'Pending',
              highlightRed: ticket.priority === 'Urgent' && ticket.status !== 'Resolved',
              linkedTicketId: ticketId,
            },
          ],
        };
      }

      const newTicket: MaintenanceTicket = {
        ...ticket,
        id: ticketId,
        linkedFollowUpId,
        linkedEquipmentLogId,
      };

      return {
        ...prev,
        maintenanceTickets: [newTicket, ...prev.maintenanceTickets],
        equipmentMaintenanceLogs: nextEqLogs,
        inventory: nextInventory,
        environmentalRoundMeta: nextEnvMeta,
      };
    });
  };

  const updateMaintenanceTicketStatus = (
    ticketId: string,
    status: TicketStatus,
    notes?: string
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const targetTicket = prev.maintenanceTickets.find((tk) => tk.id === ticketId);
      const nextTickets = prev.maintenanceTickets.map((tk) =>
        tk.id === ticketId
          ? {
              ...tk,
              status,
              resolvedDate: status === 'Resolved' ? today : null,
              notes: notes !== undefined ? notes : tk.notes,
            }
          : tk
      );

      let nextEqLogs = prev.equipmentMaintenanceLogs || [];
      let nextInventory = prev.inventory;

      const linkedLogId = targetTicket?.linkedEquipmentLogId;
      if (linkedLogId) {
        const existingLog = nextEqLogs.find((l) => l.id === linkedLogId);
        if (existingLog) {
          const nextLogStatus = mapTicketStatusToEquipmentLogStatus(
            status,
            existingLog.status
          );
          nextEqLogs = nextEqLogs.map((l) =>
            l.id === linkedLogId
              ? {
                  ...l,
                  status: nextLogStatus,
                  resolvedDate: status === 'Resolved' ? today : null,
                  verifiedBy:
                    status === 'Resolved'
                      ? l.verifiedBy || prev.defaultInspector
                      : l.verifiedBy,
                  actionTaken: notes !== undefined ? notes : l.actionTaken,
                }
              : l
          );
          if (existingLog.equipmentItemId) {
            nextInventory = prev.inventory.map((it) =>
              it.id === existingLog.equipmentItemId
                ? {
                    ...it,
                    equipmentStatus:
                      status === 'Resolved' ? 'Operational' : 'Under Maintenance',
                  }
                : it
            );
          }
        }
      }

      let nextEnvMeta = prev.environmentalRoundMeta;
      if (targetTicket?.linkedFollowUpId && prev.environmentalRoundMeta) {
        nextEnvMeta = {
          ...prev.environmentalRoundMeta,
          followUpRows: prev.environmentalRoundMeta.followUpRows.map((r) =>
            r.id === targetTicket.linkedFollowUpId
              ? {
                  ...r,
                  workOrderSubmitted: status !== 'Open',
                  dateCompleted:
                    status === 'Resolved' ? isoToSlashDate(today) : 'Pending',
                  highlightRed: status !== 'Resolved' && r.highlightRed,
                }
              : r
          ),
        };
      }

      return {
        ...prev,
        maintenanceTickets: nextTickets,
        equipmentMaintenanceLogs: nextEqLogs,
        inventory: nextInventory,
        environmentalRoundMeta: nextEnvMeta,
      };
    });
  };

  const deleteMaintenanceTicket = (ticketId: string) => {
    setData((prev) => {
      const targetTicket = prev.maintenanceTickets.find((tk) => tk.id === ticketId);
      const nextEqLogs = targetTicket?.linkedEquipmentLogId
        ? (prev.equipmentMaintenanceLogs || []).filter(
            (l) => l.id !== targetTicket.linkedEquipmentLogId
          )
        : prev.equipmentMaintenanceLogs;
      const nextEnvMeta =
        targetTicket?.linkedFollowUpId && prev.environmentalRoundMeta
          ? {
              ...prev.environmentalRoundMeta,
              followUpRows: prev.environmentalRoundMeta.followUpRows.filter(
                (r) => r.id !== targetTicket.linkedFollowUpId
              ),
            }
          : prev.environmentalRoundMeta;

      return {
        ...prev,
        maintenanceTickets: prev.maintenanceTickets.filter((tk) => tk.id !== ticketId),
        equipmentMaintenanceLogs: nextEqLogs,
        environmentalRoundMeta: nextEnvMeta,
      };
    });
  };

  // --- Oxygen Cylinder Weekly Checking Tool ---
  const logOxygenCylinderCheck = (
    cylinderId: string,
    payload: {
      pressurePsi: number;
      valveAndLeakCheck: boolean;
      securedInRack: boolean;
      conditionStatus?: string;
      spareAvailable?: boolean;
      weekNumber?: number;
      inspector: string;
      notes: string;
    }
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const cyl = prev.oxygenCylinders.find((c) => c.id === cylinderId);
      if (!cyl) return prev;

      const newLog: OxygenCheckLog = {
        id: `oxl-${Date.now().toString(36)}`,
        cylinderId,
        cylinderCode: cyl.cylinderCode,
        checkedDate: today,
        inspector: payload.inspector || prev.defaultInspector,
        pressurePsi: payload.pressurePsi,
        valvePass: payload.valveAndLeakCheck,
        securedPass: payload.securedInRack,
        notes: payload.notes,
      };

      const baseSchedule = prev.cylinderSchedule || createInitialCylinderSchedule(today);
      const nextWeeks =
        payload.weekNumber !== undefined
          ? baseSchedule.weeks.map((wk) => {
              if (wk.weekNumber !== payload.weekNumber) return wk;
              const prevRec = wk.records?.[cylinderId];
              return {
                ...wk,
                records: {
                  ...(wk.records || {}),
                  [cylinderId]: {
                    ...(prevRec || { cylinderId }),
                    cylinderId,
                    pressurePsi: payload.pressurePsi,
                    valveFunctioning: payload.valveAndLeakCheck,
                    conditionStatus:
                      payload.conditionStatus ?? cyl.conditionStatus ?? 'GOOD/ green',
                    spareAvailable: payload.spareAvailable ?? cyl.spareAvailable ?? true,
                    checkedBy: payload.inspector || prev.defaultInspector,
                    remarks: payload.notes,
                  },
                },
              };
            })
          : baseSchedule.weeks;

      return {
        ...prev,
        oxygenCylinders: prev.oxygenCylinders.map((c) =>
          c.id === cylinderId
            ? {
                ...c,
                pressurePsi: payload.pressurePsi,
                valveAndLeakCheck: payload.valveAndLeakCheck,
                securedInRack: payload.securedInRack,
                conditionStatus: payload.conditionStatus ?? c.conditionStatus ?? 'GOOD/ green',
                spareAvailable: payload.spareAvailable ?? c.spareAvailable ?? true,
                lastCheckedDate: today,
                lastCheckedBy: payload.inspector || prev.defaultInspector,
                notes: payload.notes,
              }
            : c
        ),
        cylinderSchedule: { ...baseSchedule, weeks: nextWeeks },
        oxygenLogs: [newLog, ...prev.oxygenLogs].slice(0, 100),
      };
    });
  };

  const updateOxygenCylinder = (cylinderId: string, patch: Partial<OxygenCylinder>) => {
    const normalizedPatch: Partial<OxygenCylinder> =
      patch.dateOfFilling !== undefined
        ? { ...patch, dateOfFilling: autoCorrectDateInput(patch.dateOfFilling, 'date-or-month') }
        : patch;
    setData((prev) => ({
      ...prev,
      oxygenCylinders: prev.oxygenCylinders.map((c) =>
        c.id === cylinderId ? { ...c, ...normalizedPatch } : c
      ),
    }));
  };

  const addOxygenCylinder = (cyl: Omit<OxygenCylinder, 'id'>) => {
    const newCyl: OxygenCylinder = {
      ...cyl,
      dateOfFilling: cyl.dateOfFilling
        ? autoCorrectDateInput(cyl.dateOfFilling, 'date-or-month')
        : cyl.dateOfFilling,
      id: `ox-${Date.now().toString(36)}`,
    };
    setData((prev) => ({
      ...prev,
      oxygenCylinders: [...prev.oxygenCylinders, newCyl],
    }));
  };

  const deleteOxygenCylinder = (cylinderId: string) => {
    setData((prev) => ({
      ...prev,
      oxygenCylinders: prev.oxygenCylinders.filter((c) => c.id !== cylinderId),
    }));
  };

  const updateCylinderSchedule = (
    patch: Partial<Pick<CylinderMonthlySchedule, 'wardLocation' | 'month' | 'year' | 'checkDayOfWeek'>>
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const current = prev.cylinderSchedule || createInitialCylinderSchedule(today);
      const nextMonth = patch.month ?? current.month;
      const nextYear = patch.year ?? current.year;
      const nextDay = patch.checkDayOfWeek ?? current.checkDayOfWeek;
      const scheduleChanged =
        nextMonth !== current.month ||
        nextYear !== current.year ||
        nextDay !== current.checkDayOfWeek;

      const nextWeeks = scheduleChanged
        ? buildCylinderWeeksForMonth(nextYear, nextMonth, nextDay, current.weeks)
        : current.weeks;

      return {
        ...prev,
        cylinderSchedule: {
          ...current,
          ...patch,
          month: nextMonth,
          year: nextYear,
          checkDayOfWeek: nextDay,
          weeks: nextWeeks,
        },
      };
    });
  };

  const updateCylinderWeekDate = (weekNumber: number, checkDate: string) => {
    const today = getTodayIso();
    setData((prev) => {
      const current = prev.cylinderSchedule || createInitialCylinderSchedule(today);
      return {
        ...prev,
        cylinderSchedule: {
          ...current,
          weeks: current.weeks.map((wk) =>
            wk.weekNumber === weekNumber ? { ...wk, checkDate } : wk
          ),
        },
      };
    });
  };

  const updateCylinderWeekStaff = (
    weekNumber: number,
    assignedStaff: CylinderWeekStaffMember[]
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const current = prev.cylinderSchedule || createInitialCylinderSchedule(today);
      const safeStaff =
        assignedStaff.length > 0 ? assignedStaff : createDefaultWeekStaff(weekNumber);
      return {
        ...prev,
        cylinderSchedule: {
          ...current,
          weeks: current.weeks.map((wk) =>
            wk.weekNumber === weekNumber ? { ...wk, assignedStaff: safeStaff } : wk
          ),
        },
      };
    });
  };

  const copyCylinderWeek1StaffToAll = () => {
    const today = getTodayIso();
    setData((prev) => {
      const current = prev.cylinderSchedule || createInitialCylinderSchedule(today);
      const week1 = current.weeks.find((w) => w.weekNumber === 1);
      if (!week1) return prev;
      return {
        ...prev,
        cylinderSchedule: {
          ...current,
          weeks: current.weeks.map((wk) =>
            wk.weekNumber === 1
              ? wk
              : {
                  ...wk,
                  assignedStaff: week1.assignedStaff.map((st, idx) => ({
                    ...st,
                    id: `cyl-w${wk.weekNumber}-st-${idx + 1}-${Date.now().toString(36)}`,
                  })),
                }
          ),
        },
      };
    });
  };

  const updateCylinderWeekRecord = (
    weekNumber: number,
    cylinderId: string,
    recordPatch: Partial<CylinderWeekRowRecord>
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const current = prev.cylinderSchedule || createInitialCylinderSchedule(today);
      return {
        ...prev,
        cylinderSchedule: {
          ...current,
          weeks: current.weeks.map((wk) => {
            if (wk.weekNumber !== weekNumber) return wk;
            const existing = wk.records?.[cylinderId] || { cylinderId };
            return {
              ...wk,
              records: {
                ...(wk.records || {}),
                [cylinderId]: { ...existing, ...recordPatch, cylinderId },
              },
            };
          }),
        },
      };
    });
  };

  // --- Crash Cart Weekly Checklists ---
  const updateCrashCart = (cartId: string, patch: Partial<CrashCartChecklist>) => {
    const today = getTodayIso();
    setData((prev) => {
      const nextCarts = prev.crashCarts.map((c) => (c.id === cartId ? { ...c, ...patch } : c));
      const syncedForms = syncNearExpiryInPharmacyForms(prev.pharmacyForms, nextCarts);
      return {
        ...prev,
        crashCarts: nextCarts,
        inventory: syncPharmacyFormItemsIntoIvMeds(
          prev.inventory,
          syncedForms,
          today,
          prev.defaultInspector
        ),
        pharmacyForms: syncedForms,
      };
    });
  };

  const updateCrashCartItemSlot = (
    cartId: string,
    itemId: string,
    slotIdx: number,
    value: string
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const nextCarts = prev.crashCarts.map((c) => {
        if (c.id !== cartId) return c;
        return {
          ...c,
          items: c.items.map((it) => {
            if (it.id !== itemId) return it;
            const nextSlots = [...it.slots];
            nextSlots[slotIdx] = value;
            return { ...it, slots: nextSlots };
          }),
        };
      });
      const syncedForms = syncNearExpiryInPharmacyForms(prev.pharmacyForms, nextCarts);
      return {
        ...prev,
        crashCarts: nextCarts,
        inventory: syncPharmacyFormItemsIntoIvMeds(
          prev.inventory,
          syncedForms,
          today,
          prev.defaultInspector
        ),
        pharmacyForms: syncedForms,
      };
    });
  };

  const addCrashCartItemSlot = (cartId: string, itemId: string) => {
    setData((prev) => {
      const nextCarts = prev.crashCarts.map((c) => {
        if (c.id !== cartId) return c;
        return {
          ...c,
          items: c.items.map((it) => {
            if (it.id !== itemId || it.slots.length >= 12) return it;
            return { ...it, slots: [...it.slots, ''] };
          }),
        };
      });
      return {
        ...prev,
        crashCarts: nextCarts,
      };
    });
  };

  const removeCrashCartItemSlot = (cartId: string, itemId: string, slotIdx: number) => {
    const today = getTodayIso();
    setData((prev) => {
      const nextCarts = prev.crashCarts.map((c) => {
        if (c.id !== cartId) return c;
        return {
          ...c,
          items: c.items.map((it) => {
            if (it.id !== itemId || it.slots.length <= 1) return it;
            if (slotIdx < 0 || slotIdx >= it.slots.length) return it;
            const nextSlots = it.slots.filter((_, i) => i !== slotIdx);
            return { ...it, slots: nextSlots };
          }),
        };
      });
      const syncedForms = syncNearExpiryInPharmacyForms(prev.pharmacyForms, nextCarts);
      return {
        ...prev,
        crashCarts: nextCarts,
        inventory: syncPharmacyFormItemsIntoIvMeds(
          prev.inventory,
          syncedForms,
          today,
          prev.defaultInspector
        ),
        pharmacyForms: syncedForms,
      };
    });
  };

  const addCrashCart = (defibLabel: string) => {
    const template = createInitialCrashCarts()[0];
    const cleanLabel = defibLabel.trim().toUpperCase() || 'D';
    const newCart: CrashCartChecklist = {
      ...template,
      id: `cart-${Date.now().toString(36)}`,
      defibLabel: cleanLabel,
      cartTitle: `Crash Cart ${cleanLabel}`,
      lockNumber: '',
      staffNurseComment: '',
      staffNurseName: '',
      supervisorComment: '',
      supervisorName: '',
      headNurseComment: '',
      headNurseName: '',
      staffCommentsContinued: '',
    };
    setData((prev) => {
      const nextCarts = [...prev.crashCarts, newCart];
      return {
        ...prev,
        crashCarts: nextCarts,
        pharmacyForms: syncNearExpiryInPharmacyForms(prev.pharmacyForms, nextCarts),
      };
    });
    return newCart.id;
  };

  // --- Pharmacy & Monthly Store Forms ---
  const updateCadForm = (patch: Partial<CadChecklistForm>) => {
    const today = getTodayIso();
    setData((prev) => {
      const nextForms = {
        ...prev.pharmacyForms,
        cad: { ...prev.pharmacyForms.cad, ...patch },
      };
      const syncedForms = syncNearExpiryInPharmacyForms(nextForms, prev.crashCarts);
      return {
        ...prev,
        inventory: syncPharmacyFormItemsIntoIvMeds(
          prev.inventory,
          syncedForms,
          today,
          prev.defaultInspector
        ),
        pharmacyForms: syncedForms,
      };
    });
  };

  const updateWeeklyStockForm = (
    formId: WeeklyStockFormId,
    patch: Partial<WeeklyStockChecklistForm>
  ) => {
    const today = getTodayIso();
    setData((prev) => {
      const nextForms = {
        ...prev.pharmacyForms,
        weeklyForms: {
          ...prev.pharmacyForms.weeklyForms,
          [formId]: { ...prev.pharmacyForms.weeklyForms[formId], ...patch },
        },
      };
      const syncedForms =
        formId === 'near-expiry'
          ? nextForms
          : syncNearExpiryInPharmacyForms(nextForms, prev.crashCarts);
      const nextInventory =
        formId === 'high-alert' ||
        formId === 'refrigerator' ||
        formId === 'near-expiry' ||
        formId === 'iv-fluids-lotions' ||
        formId === 'stock-meds'
          ? syncPharmacyFormItemsIntoIvMeds(
              prev.inventory,
              syncedForms,
              today,
              prev.defaultInspector
            )
          : prev.inventory;
      return {
        ...prev,
        inventory: nextInventory,
        pharmacyForms: syncedForms,
      };
    });
  };

  const updateMonthlyStoreForm = (patch: Partial<MonthlyStoreChecklistForm>) => {
    const today = getTodayIso();
    setData((prev) => {
      const nextForms = {
        ...prev.pharmacyForms,
        monthlyStore: { ...prev.pharmacyForms.monthlyStore, ...patch },
      };
      const syncedForms = syncNearExpiryInPharmacyForms(nextForms, prev.crashCarts);
      return {
        ...prev,
        inventory: syncPharmacyFormItemsIntoIvMeds(
          prev.inventory,
          syncedForms,
          today,
          prev.defaultInspector
        ),
        pharmacyForms: syncedForms,
      };
    });
  };

  const updatePharmacyRequestForm = (patch: Partial<PharmacyRequestForm>) => {
    setData((prev) => ({
      ...prev,
      pharmacyForms: {
        ...prev.pharmacyForms,
        requestForm: { ...prev.pharmacyForms.requestForm, ...patch },
      },
    }));
  };

  const addCustomRequestCatalogItem = (
    item: Omit<PharmacyCatalogItem, 'id' | 'isCustom'>
  ): PharmacyCatalogItem => {
    const created: PharmacyCatalogItem = {
      id: `custom-cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      catalog: item.catalog,
      description: item.description.trim(),
      itemCode: item.itemCode.trim(),
      defaultUom: item.defaultUom.trim() || 'Unit',
      isCustom: true,
    };
    setData((prev) => {
      const existing = prev.pharmacyForms.customRequestCatalogItems || [];
      return {
        ...prev,
        pharmacyForms: {
          ...prev.pharmacyForms,
          customRequestCatalogItems: [created, ...existing],
        },
      };
    });
    return created;
  };

  const deleteCustomRequestCatalogItem = (itemId: string) => {
    setData((prev) => {
      const existing = prev.pharmacyForms.customRequestCatalogItems || [];
      return {
        ...prev,
        pharmacyForms: {
          ...prev.pharmacyForms,
          customRequestCatalogItems: existing.filter((it) => it.id !== itemId),
        },
      };
    });
  };

  const setAutoSyncNearExpiry = (enabled: boolean) => {
    const today = getTodayIso();
    setData((prev) => {
      const updated = {
        ...prev.pharmacyForms,
        autoSyncNearExpiry: enabled,
      };
      const nextForms = enabled
        ? syncNearExpiryInPharmacyForms(updated, prev.crashCarts, true)
        : updated;
      return {
        ...prev,
        inventory: enabled
          ? syncPharmacyFormItemsIntoIvMeds(
              prev.inventory,
              nextForms,
              today,
              prev.defaultInspector
            )
          : prev.inventory,
        pharmacyForms: nextForms,
      };
    });
  };

  const resyncNearExpiry = () => {
    const today = getTodayIso();
    setData((prev) => {
      const syncedForms = syncNearExpiryInPharmacyForms(prev.pharmacyForms, prev.crashCarts, true);
      return {
        ...prev,
        inventory: syncPharmacyFormItemsIntoIvMeds(
          prev.inventory,
          syncedForms,
          today,
          prev.defaultInspector
        ),
        pharmacyForms: syncedForms,
      };
    });
  };

  const updateTransferBagMeta = (patch: Partial<TransferBagChecklistMeta>) => {
    setData((prev) => ({
      ...prev,
      transferBagMeta: {
        ...createInitialTransferBagMeta(getTodayIso()),
        ...(prev.transferBagMeta || {}),
        ...patch,
      },
    }));
  };

  const updateIvMedsAuditMeta = (patch: Partial<IvMedsAuditMeta>) => {
    setData((prev) => {
      const current = hydrateIvMedsAuditMeta(prev.ivMedsAuditMeta, getTodayIso());
      const nextMonth = patch.month !== undefined ? patch.month : current.month || '';
      const nextYear = patch.year !== undefined ? patch.year : current.year || '';
      const combined = [nextMonth.trim(), nextYear.trim()].filter(Boolean).join(' ');
      return {
        ...prev,
        ivMedsAuditMeta: {
          ...current,
          ...patch,
          monthYear:
            patch.month !== undefined || patch.year !== undefined
              ? combined
              : patch.monthYear !== undefined
                ? patch.monthYear
                : current.monthYear,
        },
      };
    });
  };

  const updateSectionMeta = (sectionId: string, patch: Partial<SectionPeriodMeta>) => {
    const today = getTodayIso();
    setData((prev) => {
      const prevMap = prev.sectionMeta || {};
      const existing = prevMap[sectionId] || createDefaultSectionPeriodMeta(today);
      return {
        ...prev,
        sectionMeta: {
          ...prevMap,
          [sectionId]: {
            ...existing,
            ...patch,
          },
        },
      };
    });
  };

  const resyncIvMedsFromForms = () => {
    const today = getTodayIso();
    setData((prev) => ({
      ...prev,
      inventory: syncPharmacyFormItemsIntoIvMeds(
        prev.inventory,
        prev.pharmacyForms,
        today,
        prev.defaultInspector
      ),
    }));
  };

  // --- Store Room Lists (Store 1, Store 2, etc.) ---
  const addStoreRoom = (
    name: string,
    options?: {
      seedMode?: 'empty' | 'standard-catalog' | 'copy-from';
      sourceRoomId?: string;
      description?: string;
    }
  ): string => {
    const today = getTodayIso();
    const trimmedName = name.trim() || 'New Store Room';
    const newId = `store-room-${Date.now()}`;
    const seedMode = options?.seedMode || 'empty';
    const sourceRoomId = options?.sourceRoomId;
    const description = options?.description?.trim() || undefined;

    setData((prev) => {
      const existingRooms = hydrateStoreRooms(prev.storeRooms);
      const nextRooms: StoreRoomList[] = [
        ...existingRooms,
        { id: newId, name: trimmedName, description },
      ];

      let addedItems: InventoryItem[] = [];
      if (seedMode === 'standard-catalog') {
        addedItems = createInitialStoreItems(today, newId);
      } else if (seedMode === 'copy-from' && sourceRoomId) {
        const sourceItems = prev.inventory.filter(
          (it) =>
            it.categoryId === 'store' &&
            (it.storeRoomId || DEFAULT_STORE_ROOM_ID) === sourceRoomId
        );
        addedItems = sourceItems.map((it, idx) => ({
          ...it,
          id: `${newId}-copy-${idx + 1}-${Date.now()}`,
          storeRoomId: newId,
          quantity: 0,
          expiryDate: null,
          secondExpiryDate: null,
          lastCheckedDate: today,
          lastCheckedBy: prev.defaultInspector,
        }));
      }

      return {
        ...prev,
        storeRooms: nextRooms,
        inventory: addedItems.length > 0 ? [...prev.inventory, ...addedItems] : prev.inventory,
      };
    });

    return newId;
  };

  const renameStoreRoom = (roomId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setData((prev) => ({
      ...prev,
      storeRooms: hydrateStoreRooms(prev.storeRooms).map((room) =>
        room.id === roomId ? { ...room, name: trimmed } : room
      ),
    }));
  };

  const deleteStoreRoom = (roomId: string) => {
    setData((prev) => {
      const existingRooms = hydrateStoreRooms(prev.storeRooms);
      if (existingRooms.length <= 1) return prev;
      return {
        ...prev,
        storeRooms: existingRooms.filter((room) => room.id !== roomId),
        inventory: prev.inventory.filter(
          (it) =>
            !(
              it.categoryId === 'store' &&
              (it.storeRoomId || DEFAULT_STORE_ROOM_ID) === roomId
            )
        ),
      };
    });
  };

  const populateStoreRoomWithCatalog = (roomId: string) => {
    const today = getTodayIso();
    setData((prev) => {
      const existingInRoom = prev.inventory.filter(
        (it) =>
          it.categoryId === 'store' && (it.storeRoomId || DEFAULT_STORE_ROOM_ID) === roomId
      );
      if (existingInRoom.length > 0) return prev;
      const catalogItems = createInitialStoreItems(today, roomId);
      return {
        ...prev,
        inventory: [...prev.inventory, ...catalogItems],
      };
    });
  };

  const copyStoreRoomItems = (sourceRoomId: string, targetRoomId: string) => {
    if (!sourceRoomId || !targetRoomId || sourceRoomId === targetRoomId) return;
    const today = getTodayIso();
    setData((prev) => {
      const sourceItems = prev.inventory.filter(
        (it) =>
          it.categoryId === 'store' && (it.storeRoomId || DEFAULT_STORE_ROOM_ID) === sourceRoomId
      );
      if (sourceItems.length === 0) return prev;
      const stamp = Date.now();
      const copied = sourceItems.map((it, idx) => ({
        ...it,
        id: `${targetRoomId}-copy-${idx + 1}-${stamp}`,
        storeRoomId: targetRoomId,
        quantity: 0,
        expiryDate: null,
        secondExpiryDate: null,
        lastCheckedDate: today,
        lastCheckedBy: prev.defaultInspector,
      }));
      return {
        ...prev,
        inventory: [...prev.inventory, ...copied],
      };
    });
  };

  // --- Admin User & Staff Module Assignments ---
  const switchActiveProfile = (profileId: string) => {
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const isValid =
        profileId === 'admin' ||
        profileId === '' ||
        current.staffMembers.some((s) => s.id === profileId && s.status === 'active');
      if (!isValid) return prev;
      return {
        ...prev,
        accessControl: {
          ...current,
          activeProfileId: profileId,
        },
      };
    });
  };

  const addStaffMember = (member: Omit<WardStaffMember, 'id'>): string => {
    const newId = `staff-${Date.now().toString(36)}`;
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const cleanName = member.name.trim();
      const validPassword =
        member.password && isValidAccountPassword(member.password)
          ? member.password.trim()
          : DEFAULT_STAFF_PASSWORD;
      return {
        ...prev,
        accessControl: {
          ...current,
          staffMembers: [
            ...current.staffMembers,
            {
              ...member,
              id: newId,
              name: cleanName,
              roleTitle: member.roleTitle.trim() || 'Staff Nurse',
              email: ensureHospitalAccountEmail(
                member.email || '',
                deriveHospitalLocalPart(cleanName, 'staff')
              ),
              password: validPassword,
            },
          ],
        },
      };
    });
    return newId;
  };

  const updateStaffMember = (
    staffId: string,
    patch: Partial<Omit<WardStaffMember, 'id'>>
  ) => {
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const updatedStaff = current.staffMembers.map((s) => {
        if (s.id !== staffId) return s;
        const nextName = patch.name !== undefined ? patch.name.trim() || s.name : s.name;
        const rawEmail = patch.email !== undefined ? patch.email : s.email || '';
        const nextPassword =
          patch.password !== undefined && isValidAccountPassword(patch.password)
            ? patch.password.trim()
            : s.password && isValidAccountPassword(s.password)
              ? s.password.trim()
              : DEFAULT_STAFF_PASSWORD;
        return {
          ...s,
          ...patch,
          name: nextName,
          email: ensureHospitalAccountEmail(rawEmail, deriveHospitalLocalPart(nextName, 'staff')),
          password: nextPassword,
        };
      });
      const passwordWasUpdated =
        patch.password !== undefined && isValidAccountPassword(patch.password);
      const nowIso = new Date().toISOString();
      const updatedResetRequests = (current.passwordResetRequests || []).map((req) =>
        passwordWasUpdated && req.staffId === staffId && req.status === 'pending'
          ? { ...req, status: 'resolved' as const, resolvedAt: nowIso, resolvedBy: 'Updated' }
          : req
      );
      const activeStillValid =
        current.activeProfileId === '' ||
        current.activeProfileId === 'admin' ||
        updatedStaff.some((s) => s.id === current.activeProfileId && s.status === 'active');
      return {
        ...prev,
        accessControl: {
          ...current,
          activeProfileId: activeStillValid ? current.activeProfileId : '',
          staffMembers: updatedStaff,
          passwordResetRequests: updatedResetRequests,
        },
      };
    });
  };

  const deleteStaffMember = (staffId: string) => {
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const remainingStaff = current.staffMembers.filter((s) => s.id !== staffId);
      const cleanedAnnualPlan: AnnualPlanByYear = {};
      if (current.annualPlan) {
        for (const [yrStr, yrObj] of Object.entries(current.annualPlan)) {
          const yr = Number(yrStr);
          cleanedAnnualPlan[yr] = {};
          for (let m = 1; m <= 12; m += 1) {
            const monthMap = yrObj[m] || {};
            const nextMonthMap: Record<string, string[]> = {};
            for (const [modKey, ids] of Object.entries(monthMap)) {
              nextMonthMap[modKey] = (ids || []).filter((id) => id !== staffId);
            }
            cleanedAnnualPlan[yr][m] = nextMonthMap;
          }
        }
      }
      return {
        ...prev,
        accessControl: {
          ...current,
          activeProfileId:
            current.activeProfileId === staffId ? '' : current.activeProfileId,
          staffMembers: remainingStaff,
          annualPlan: cleanedAnnualPlan,
          passwordResetRequests: (current.passwordResetRequests || []).filter(
            (r) => r.staffId !== staffId
          ),
        },
      };
    });
  };

  const setStaffModulePermission = (
    staffId: string,
    group: 'task' | 'inventory',
    moduleKey: string,
    level: PermissionLevel
  ) => {
    // Staff assignments are capped at 'edit' (Admin holds full Add/Delete authority)
    const safeLevel: PermissionLevel = level === 'full' ? 'edit' : level;
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      return {
        ...prev,
        accessControl: {
          ...current,
          staffMembers: current.staffMembers.map((s) => {
            if (s.id !== staffId) return s;
            if (group === 'task') {
              return {
                ...s,
                taskPermissions: {
                  ...s.taskPermissions,
                  [moduleKey]: safeLevel,
                },
              };
            }
            return {
              ...s,
              inventoryPermissions: {
                ...s.inventoryPermissions,
                [moduleKey]: safeLevel,
              },
            };
          }),
        },
      };
    });
  };

  const updateAdminCredentials = (patch: {
    adminDisplayName?: string;
    adminUsername?: string;
    adminPassword?: string;
  }) => {
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      return {
        ...prev,
        accessControl: {
          ...current,
          adminDisplayName: patch.adminDisplayName?.trim() || current.adminDisplayName,
          adminUsername: ensureHospitalAccountEmail(
            patch.adminUsername?.trim() || current.adminUsername,
            'admin'
          ),
          adminPassword:
            patch.adminPassword && isValidAccountPassword(patch.adminPassword)
              ? patch.adminPassword.trim()
              : current.adminPassword,
        },
      };
    });
  };

  const requestPasswordReset = (
    accountEmailInput: string,
    note?: string
  ): { ok: boolean; message: string } => {
    const normalized = accountEmailInput.trim().toLowerCase();
    if (!isHospitalAccountEmail(normalized)) {
      return {
        ok: false,
        message: `Please enter a valid username ending with ${HOSPITAL_ACCOUNT_DOMAIN}.`,
      };
    }

    syncFromStorage();
    const current = hydrateAccessControl(dataRef.current.accessControl);
    const adminEmail = ensureHospitalAccountEmail(current.adminUsername, 'admin');
    if (normalized === adminEmail) {
      return {
        ok: false,
        message:
          'Admin passwords are managed directly by the Ward Administrator in Admin & Staff → Admin Account & Rules.',
      };
    }

    const matchedStaff = current.staffMembers.find(
      (member) =>
        ensureHospitalAccountEmail(
          member.email || '',
          deriveHospitalLocalPart(member.name, 'staff')
        ) === normalized
    );

    if (!matchedStaff) {
      return {
        ok: false,
        message: 'No ward staff account matches this username. Please check with Ward Admin.',
      };
    }

    if (matchedStaff.status !== 'active') {
      return {
        ok: false,
        message: 'This staff account is inactive. Please contact Ward Admin directly.',
      };
    }

    const cleanNote = note?.trim() || undefined;
    const nowIso = new Date().toISOString();
    const requestEmail = ensureHospitalAccountEmail(
      matchedStaff.email || '',
      deriveHospitalLocalPart(matchedStaff.name, 'staff')
    );

    setData((prev) => {
      const ac = hydrateAccessControl(prev.accessControl);
      const existing = ac.passwordResetRequests || [];
      const existingPendingIdx = existing.findIndex(
        (r) => r.staffId === matchedStaff.id && r.status === 'pending'
      );

      let nextRequests: PasswordResetRequest[];
      if (existingPendingIdx >= 0) {
        const refreshed: PasswordResetRequest = {
          ...existing[existingPendingIdx],
          staffName: matchedStaff.name,
          accountEmail: requestEmail,
          requestedAt: nowIso,
          note: cleanNote ?? existing[existingPendingIdx].note,
        };
        nextRequests = [
          refreshed,
          ...existing.filter((_, idx) => idx !== existingPendingIdx),
        ].slice(0, 50);
      } else {
        const newReq: PasswordResetRequest = {
          id: `pwr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          staffId: matchedStaff.id,
          staffName: matchedStaff.name,
          accountEmail: requestEmail,
          requestedAt: nowIso,
          note: cleanNote,
          status: 'pending',
        };
        nextRequests = [newReq, ...existing].slice(0, 50);
      }

      return {
        ...prev,
        accessControl: {
          ...ac,
          passwordResetRequests: nextRequests,
        },
      };
    });

    return {
      ok: true,
      message: `Password reset request sent to Ward Admin for ${requestEmail}. Once reset, sign in and change your password anytime from your account.`,
    };
  };

  const resolvePasswordResetRequest = (
    requestId: string,
    newPassword: string,
    resolvedBy?: string
  ): boolean => {
    if (!isValidAccountPassword(newPassword)) return false;
    const cleanPwd = newPassword.trim();
    const nowIso = new Date().toISOString();
    let resolved = false;

    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const targetReq = (current.passwordResetRequests || []).find((r) => r.id === requestId);
      if (!targetReq) return prev;
      resolved = true;
      return {
        ...prev,
        accessControl: {
          ...current,
          staffMembers: current.staffMembers.map((s) =>
            s.id === targetReq.staffId ? { ...s, password: cleanPwd } : s
          ),
          passwordResetRequests: (current.passwordResetRequests || []).map((r) =>
            r.staffId === targetReq.staffId && r.status === 'pending'
              ? {
                  ...r,
                  status: 'resolved' as const,
                  resolvedAt: nowIso,
                  resolvedBy: resolvedBy?.trim() || current.adminDisplayName,
                }
              : r
          ),
        },
      };
    });

    return resolved;
  };

  const dismissPasswordResetRequest = (requestId: string) => {
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      return {
        ...prev,
        accessControl: {
          ...current,
          passwordResetRequests: (current.passwordResetRequests || []).filter(
            (r) => r.id !== requestId
          ),
        },
      };
    });
  };

  // --- Full-Year Monthly Staff Assignment Plan (1–4 Staff per Task per Month) ---
  const setAnnualTaskStaff = (
    year: number,
    month: number,
    moduleKey: string,
    staffIds: string[]
  ) => {
    if (month < 1 || month > 12) return;
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const activeIdSet = new Set(
        current.staffMembers.filter((s) => s.status === 'active').map((s) => s.id)
      );
      const cappedIds = Array.from(new Set(staffIds.filter((id) => activeIdSet.has(id)))).slice(
        0,
        MAX_STAFF_PER_TASK
      );
      const existingPlan = current.annualPlan || {};
      const existingYear =
        existingPlan[year] || createInitialAnnualPlanForYear(current.staffMembers);
      const existingMonth = existingYear[month] || {};
      return {
        ...prev,
        accessControl: {
          ...current,
          annualPlan: {
            ...existingPlan,
            [year]: {
              ...existingYear,
              [month]: {
                ...existingMonth,
                [moduleKey]: cappedIds,
              },
            },
          },
        },
      };
    });
  };

  const copyAnnualTaskAcrossYear = (
    year: number,
    sourceMonth: number,
    moduleKey: string,
    overrideStaffIds?: string[]
  ) => {
    if (sourceMonth < 1 || sourceMonth > 12) return;
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const activeIdSet = new Set(
        current.staffMembers.filter((s) => s.status === 'active').map((s) => s.id)
      );
      const existingPlan = current.annualPlan || {};
      const existingYear =
        existingPlan[year] || createInitialAnnualPlanForYear(current.staffMembers);
      const rawIds = overrideStaffIds ?? existingYear[sourceMonth]?.[moduleKey] ?? [];
      const cappedIds = Array.from(new Set(rawIds.filter((id) => activeIdSet.has(id)))).slice(
        0,
        MAX_STAFF_PER_TASK
      );
      const nextYear: Record<number, Record<string, string[]>> = { ...existingYear };
      for (let m = 1; m <= 12; m += 1) {
        nextYear[m] = {
          ...(nextYear[m] || {}),
          [moduleKey]: [...cappedIds],
        };
      }
      return {
        ...prev,
        accessControl: {
          ...current,
          annualPlan: {
            ...existingPlan,
            [year]: nextYear,
          },
        },
      };
    });
  };

  const copyAnnualMonthToAllMonths = (year: number, sourceMonth: number) => {
    if (sourceMonth < 1 || sourceMonth > 12) return;
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const existingPlan = current.annualPlan || {};
      const existingYear =
        existingPlan[year] || createInitialAnnualPlanForYear(current.staffMembers);
      const sourceMap = existingYear[sourceMonth] || {};
      const nextYear: Record<number, Record<string, string[]>> = {};
      for (let m = 1; m <= 12; m += 1) {
        const cloned: Record<string, string[]> = {};
        for (const [k, ids] of Object.entries(sourceMap)) {
          cloned[k] = [...ids];
        }
        nextYear[m] = cloned;
      }
      return {
        ...prev,
        accessControl: {
          ...current,
          annualPlan: {
            ...existingPlan,
            [year]: nextYear,
          },
        },
      };
    });
  };

  const autoRotateAnnualPlan = (
    year: number,
    moduleKeys: string[],
    staffPerTask = 1
  ) => {
    setData((prev) => {
      const current = hydrateAccessControl(prev.accessControl);
      const generatedYear = createInitialAnnualPlanForYear(
        current.staffMembers,
        moduleKeys,
        staffPerTask
      );
      return {
        ...prev,
        accessControl: {
          ...current,
          annualPlan: {
            ...(current.annualPlan || {}),
            [year]: generatedYear,
          },
        },
      };
    });
  };

  // --- Backup & Reset ---
  const importBackupData = (imported: WardStoreData) => {
    const initial = createInitialWardData();
    const nextCarts =
      Array.isArray(imported.crashCarts) && imported.crashCarts.length > 0
        ? imported.crashCarts
        : initial.crashCarts;
    const baseForms = createInitialPharmacyForms();
    const rawForms = imported.pharmacyForms
      ? {
          ...baseForms,
          ...imported.pharmacyForms,
          weeklyForms: {
            ...baseForms.weeklyForms,
            ...(imported.pharmacyForms.weeklyForms || {}),
          },
          requestForm: {
            ...baseForms.requestForm,
            ...(imported.pharmacyForms.requestForm || {}),
          },
          customRequestCatalogItems: Array.isArray(
            imported.pharmacyForms.customRequestCatalogItems
          )
            ? imported.pharmacyForms.customRequestCatalogItems
            : [],
        }
      : initial.pharmacyForms;
    const today = getTodayIso();
    const hydratedForms = syncNearExpiryInPharmacyForms(rawForms, nextCarts);
    const nextInventory = Array.isArray(imported.inventory)
      ? migrateLegacyEquipmentInventory(
          migrateLegacyBloodTrolleyInventory(
            migrateLegacyPrepRoomInventory(
              migrateLegacyProcedureTrolleyInventory(
                migrateLegacyIvMedsInventory(
                  migrateLegacyStoreInventory(
                    migrateLegacyTransferBagInventory(imported.inventory),
                    today
                  ),
                  hydratedForms,
                  today,
                  imported.defaultInspector || initial.defaultInspector
                ),
                today
              ),
              today
            ),
            today
          ),
          today
        )
      : initial.inventory;
    const rawImportedEqLogs = Array.isArray(imported.equipmentMaintenanceLogs)
      ? imported.equipmentMaintenanceLogs
      : createInitialEquipmentMaintenanceLogs(today);
    const syncedImportedEquip = syncMaintenanceTicketsFromEquipmentLogs(
      rawImportedEqLogs,
      Array.isArray(imported.maintenanceTickets)
        ? imported.maintenanceTickets
        : initial.maintenanceTickets,
      imported.defaultInspector || initial.defaultInspector,
      today
    );
    const importedBase: WardStoreData = {
      ...initial,
      ...imported,
      inventory: nextInventory,
      environmentalChecks: migrateLegacyEnvironmentalChecks(imported.environmentalChecks, today),
      environmentalRoundMeta: hydrateEnvironmentalRoundMeta(
        imported.environmentalRoundMeta,
        today
      ),
      equipmentMaintenanceLogs: syncedImportedEquip.equipmentLogs,
      maintenanceTickets: syncedImportedEquip.maintenanceTickets,
      oxygenCylinders: migrateLegacyOxygenCylinders(imported.oxygenCylinders, today),
      cylinderSchedule: hydrateCylinderSchedule(imported.cylinderSchedule, today),
      crashCarts: nextCarts,
      pharmacyForms: hydratedForms,
      transferBagMeta: {
        ...createInitialTransferBagMeta(today),
        ...(imported.transferBagMeta || {}),
      },
      ivMedsAuditMeta: hydrateIvMedsAuditMeta(imported.ivMedsAuditMeta, today),
      sectionMeta: hydrateSectionMeta(imported.sectionMeta, today),
      storeRooms: hydrateStoreRooms(imported.storeRooms),
      accessControl: hydrateAccessControl(
        imported.accessControl
          ? {
              ...imported.accessControl,
              activeProfileId: dataRef.current.accessControl?.activeProfileId || '',
            }
          : {
              ...createInitialAccessControl(),
              activeProfileId: dataRef.current.accessControl?.activeProfileId || '',
            },
        false
      ),
      lastBackupDate: today,
    };
    const normalizedImported = normalizeStoreDates(importedBase);
    setData({
      ...normalizedImported,
      ...hydrateAndPruneHistory(normalizedImported, today),
    });
  };

  // --- 6-Month Rolling Record History & Auto-Delete Earlier Months ---
  const saveMonthlySnapshot = (
    targetMonthKey?: string,
    actor?: string
  ): { monthKey: string; deletedMonths: string[] } => {
    const today = getTodayIso();
    const monthKey = targetMonthKey && /^\d{4}-\d{2}$/.test(targetMonthKey)
      ? targetMonthKey
      : getMonthKey(today);
    let deletedMonthsResult: string[] = [];

    setData((prev) => {
      const categories = [...CORE_CATEGORIES, ...(prev.customCategories || [])];
      const savedBy = actor?.trim() || prev.defaultInspector || 'Ward Admin';
      const snap = buildMonthlySnapshot(prev, categories, monthKey, savedBy, today, false);
      const existing = Array.isArray(prev.monthlyHistory) ? prev.monthlyHistory : [];
      const mergedMonthly = [snap, ...existing.filter((m) => m.monthKey !== monthKey)];

      const logEntry = createHistoryLogEntry({
        date: today,
        module: 'Record Archive',
        action: 'Monthly Record Archived',
        summary: `Saved ${formatMonthKeyLabel(monthKey)} snapshot (${snap.summary.tasksCompleted}/${snap.summary.tasksTotal} tasks, ${snap.summary.inventoryTotal} inventory items).`,
        actor: savedBy,
      });

      const pruned = pruneHistoryToSixMonths({
        monthlyHistory: mergedMonthly,
        activityHistory: [logEntry, ...(prev.activityHistory || [])],
        oxygenLogs: prev.oxygenLogs || [],
        referenceDateIso: today,
        maxMonths: HISTORY_RETENTION_MONTHS,
      });

      deletedMonthsResult = pruned.deletedMonths;

      const finalActivity =
        pruned.deletedMonths.length > 0
          ? [
              createHistoryLogEntry({
                date: today,
                module: 'Record Archive',
                action: 'Earlier Month Auto-Deleted',
                summary: `6-month retention enforced: permanently deleted ${pruned.deletedMonths
                  .map(formatMonthKeyLabel)
                  .join(', ')}.`,
                actor: 'System Retention',
              }),
              ...pruned.activityHistory,
            ]
          : pruned.activityHistory;

      return {
        ...prev,
        monthlyHistory: pruned.monthlyHistory,
        activityHistory: finalActivity,
        oxygenLogs: pruned.oxygenLogs,
        historyRetentionMeta: {
          retentionMonths: HISTORY_RETENTION_MONTHS,
          lastPrunedAt: new Date().toISOString(),
          lastDeletedMonths:
            pruned.deletedMonths.length > 0
              ? pruned.deletedMonths
              : prev.historyRetentionMeta?.lastDeletedMonths || [],
          lastDeletedEntriesCount:
            pruned.deletedMonths.length > 0 || pruned.deletedEntriesCount > 0
              ? pruned.deletedEntriesCount
              : prev.historyRetentionMeta?.lastDeletedEntriesCount || 0,
        },
      };
    });

    return { monthKey, deletedMonths: deletedMonthsResult };
  };

  const runSixMonthRetentionCleanup = (
    actor?: string
  ): { deletedMonths: string[]; deletedEntriesCount: number } => {
    const today = getTodayIso();
    let result = { deletedMonths: [] as string[], deletedEntriesCount: 0 };

    setData((prev) => {
      const pruned = pruneHistoryToSixMonths({
        monthlyHistory: prev.monthlyHistory || [],
        activityHistory: prev.activityHistory || [],
        oxygenLogs: prev.oxygenLogs || [],
        referenceDateIso: today,
        maxMonths: HISTORY_RETENTION_MONTHS,
      });

      result = {
        deletedMonths: pruned.deletedMonths,
        deletedEntriesCount: pruned.deletedEntriesCount,
      };

      const logEntry = createHistoryLogEntry({
        date: today,
        module: 'Record Archive',
        action: '6-Month Retention Check',
        summary:
          pruned.deletedMonths.length > 0 || pruned.deletedEntriesCount > 0
            ? `Deleted earlier data: ${pruned.deletedMonths.map(formatMonthKeyLabel).join(', ') || 'old entries'} (${pruned.deletedEntriesCount} log entries removed).`
            : 'All stored records are within the active 6-month window. No earlier data to delete.',
        actor: actor?.trim() || prev.defaultInspector || 'Ward Admin',
      });

      return {
        ...prev,
        monthlyHistory: pruned.monthlyHistory,
        activityHistory: [logEntry, ...pruned.activityHistory],
        oxygenLogs: pruned.oxygenLogs,
        historyRetentionMeta: {
          retentionMonths: HISTORY_RETENTION_MONTHS,
          lastPrunedAt: new Date().toISOString(),
          lastDeletedMonths:
            pruned.deletedMonths.length > 0
              ? pruned.deletedMonths
              : prev.historyRetentionMeta?.lastDeletedMonths || [],
          lastDeletedEntriesCount:
            pruned.deletedEntriesCount > 0
              ? pruned.deletedEntriesCount
              : prev.historyRetentionMeta?.lastDeletedEntriesCount || 0,
        },
      };
    });

    return result;
  };

  const deleteMonthlySnapshot = (monthKey: string, actor?: string) => {
    const today = getTodayIso();
    setData((prev) => {
      const savedBy = actor?.trim() || prev.defaultInspector || 'Ward Admin';
      const nextMonthly = (prev.monthlyHistory || []).filter((m) => m.monthKey !== monthKey);
      const nextActivity = (prev.activityHistory || []).filter((a) => a.monthKey !== monthKey);
      const nextOxygenLogs = (prev.oxygenLogs || []).filter(
        (l) => getMonthKey(l.checkedDate) !== monthKey
      );
      const logEntry = createHistoryLogEntry({
        date: today,
        module: 'Record Archive',
        action: 'Archived Month Deleted',
        summary: `Removed ${formatMonthKeyLabel(monthKey)} record archive and its monthly logs.`,
        actor: savedBy,
      });
      return {
        ...prev,
        monthlyHistory: nextMonthly,
        activityHistory: [logEntry, ...nextActivity],
        oxygenLogs: nextOxygenLogs,
        historyRetentionMeta: {
          retentionMonths: HISTORY_RETENTION_MONTHS,
          lastPrunedAt: new Date().toISOString(),
          lastDeletedMonths: [monthKey],
          lastDeletedEntriesCount: (prev.activityHistory || []).length - nextActivity.length,
        },
      };
    });
  };

  const markBackupDone = () => {
    setData((prev) => ({ ...prev, lastBackupDate: getTodayIso() }));
  };

  const resetToInitialData = () => {
    const fresh = createInitialWardData();
    const activeId = dataRef.current.accessControl?.activeProfileId === 'admin' ? 'admin' : '';
    setData({
      ...fresh,
      accessControl: fresh.accessControl
        ? { ...fresh.accessControl, activeProfileId: activeId }
        : undefined,
    });
  };

  return {
    data,
    syncFromStorage,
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
    addCrashCartItemSlot,
    removeCrashCartItemSlot,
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
  };
}
