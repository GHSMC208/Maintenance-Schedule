import type {
  CategoryMeta,
  HistoryModuleTag,
  HistoryRetentionMeta,
  MonthlyInventoryCategorySummary,
  MonthlyRecordSnapshot,
  OxygenCheckLog,
  RecordHistoryLogEntry,
  WardStoreData,
} from '../types/ward';
import { getCylinderPressureState, getExpiryStatus } from './dateUtils';

export const HISTORY_RETENTION_MONTHS = 6;
const MAX_ACTIVITY_LOGS = 400;

export function getMonthKey(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}`;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMonthKeyShort(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getRollingWindowMonthKeys(
  referenceDateIso: string,
  months = HISTORY_RETENTION_MONTHS
): string[] {
  const latestMonthKey = getMonthKey(referenceDateIso);
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    keys.push(shiftMonthKey(latestMonthKey, -i));
  }
  return keys;
}

export function buildMonthlySnapshot(
  data: Pick<
    WardStoreData,
    | 'tasks'
    | 'inventory'
    | 'crashCarts'
    | 'environmentalChecks'
    | 'oxygenCylinders'
    | 'oxygenLogs'
    | 'maintenanceTickets'
  >,
  categories: CategoryMeta[],
  monthKey: string,
  savedBy: string,
  referenceDateIso: string,
  autoSaved = true
): MonthlyRecordSnapshot {
  const categoryLabelMap = new Map<string, string>();
  for (const cat of categories) {
    categoryLabelMap.set(cat.id, cat.shortLabel || cat.label);
  }

  let expiredCount = 0;
  let expiringSoonCount = 0;
  let lowStockCount = 0;

  const byCatMap = new Map<string, MonthlyInventoryCategorySummary>();
  for (const cat of categories) {
    byCatMap.set(cat.id, {
      categoryId: cat.id,
      categoryLabel: cat.shortLabel || cat.label,
      total: 0,
      expired: 0,
      expiringSoon: 0,
      lowStock: 0,
    });
  }

  const inventoryAlerts: MonthlyRecordSnapshot['details']['inventoryAlerts'] = [];

  for (const item of data.inventory) {
    const exp = getExpiryStatus(item.expiryDate, referenceDateIso);
    const isExpired = exp.state === 'expired';
    const isExpiringSoon = exp.state === 'expiring-soon';
    const isLowStock = item.quantity < item.parLevel;

    if (isExpired) expiredCount += 1;
    else if (isExpiringSoon) expiringSoonCount += 1;
    if (isLowStock) lowStockCount += 1;

    const bucket = byCatMap.get(item.categoryId) || {
      categoryId: item.categoryId,
      categoryLabel: categoryLabelMap.get(item.categoryId) || item.categoryId,
      total: 0,
      expired: 0,
      expiringSoon: 0,
      lowStock: 0,
    };
    bucket.total += 1;
    if (isExpired) bucket.expired += 1;
    else if (isExpiringSoon) bucket.expiringSoon += 1;
    if (isLowStock) bucket.lowStock += 1;
    byCatMap.set(item.categoryId, bucket);

    if ((isExpired || isExpiringSoon || isLowStock) && inventoryAlerts.length < 60) {
      inventoryAlerts.push({
        id: item.id,
        name: item.name,
        categoryId: item.categoryId,
        categoryLabel: bucket.categoryLabel,
        unit: item.unit,
        quantity: item.quantity,
        parLevel: item.parLevel,
        expiryDate: item.expiryDate,
        issue: isExpired ? 'Expired' : isExpiringSoon ? 'Expiring Soon' : 'Low Stock',
        lastCheckedBy: item.lastCheckedBy || savedBy,
      });
    }
  }

  const tasksCompleted = data.tasks.filter((t) => t.status === 'completed').length;
  const tasksFollowUp = data.tasks.filter((t) => t.status === 'follow-up').length;

  const environmentalPass = data.environmentalChecks.filter((c) => c.result === 'pass').length;
  const environmentalActionNeeded = data.environmentalChecks.filter(
    (c) => c.result === 'action-needed'
  ).length;

  const oxygenCriticalCount = data.oxygenCylinders.filter(
    (c) => getCylinderPressureState(c).state === 'critical'
  ).length;
  const oxygenCheckedCount = data.oxygenCylinders.filter(
    (c) => getMonthKey(c.lastCheckedDate) === monthKey
  ).length;

  const maintenanceOpen = data.maintenanceTickets.filter((t) => t.status !== 'Resolved').length;
  const maintenanceResolved = data.maintenanceTickets.filter((t) => t.status === 'Resolved').length;

  const monthOxygenLogs = data.oxygenLogs
    .filter((l) => getMonthKey(l.checkedDate) === monthKey)
    .slice(0, 40)
    .map((l) => ({
      id: l.id,
      cylinderCode: l.cylinderCode,
      checkedDate: l.checkedDate,
      inspector: l.inspector,
      pressurePsi: l.pressurePsi,
      valvePass: l.valvePass,
      securedPass: l.securedPass,
    }));

  return {
    monthKey,
    label: formatMonthKeyLabel(monthKey),
    savedAt: new Date().toISOString(),
    savedBy,
    autoSaved,
    summary: {
      tasksCompleted,
      tasksFollowUp,
      tasksTotal: data.tasks.length,
      inventoryTotal: data.inventory.length,
      expiredCount,
      expiringSoonCount,
      lowStockCount,
      crashCartsChecked: data.crashCarts.filter((c) => c.weeklyCheck).length,
      crashCartsTotal: data.crashCarts.length,
      environmentalPass,
      environmentalActionNeeded,
      environmentalTotal: data.environmentalChecks.length,
      oxygenCheckedCount,
      oxygenCriticalCount,
      oxygenTotal: data.oxygenCylinders.length,
      maintenanceOpen,
      maintenanceResolved,
    },
    details: {
      inventoryByCategory: Array.from(byCatMap.values()),
      tasks: data.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        category: t.category,
        unit: t.unit,
        frequency: t.frequency,
        status: t.status,
        lastCompletedDate: t.lastCompletedDate,
        lastInspector: t.lastInspector,
        dueDate: t.dueDate,
      })),
      inventoryAlerts,
      crashCarts: data.crashCarts.map((c) => ({
        id: c.id,
        cartTitle: c.cartTitle,
        checkDate: c.checkDate,
        lockNumber: c.lockNumber,
        weeklyCheck: c.weeklyCheck,
        staffNurseName: c.staffNurseName,
      })),
      environmentalIssues: data.environmentalChecks
        .filter((c) => c.result === 'action-needed')
        .slice(0, 30)
        .map((c) => ({
          id: c.id,
          section: c.section,
          title: c.title,
          location: c.location,
          result: c.result,
          inspector: c.inspector,
          notes: c.notes,
        })),
      oxygenLogs: monthOxygenLogs,
      maintenanceTickets: data.maintenanceTickets.slice(0, 40).map((t) => ({
        id: t.id,
        title: t.title,
        department: t.department,
        priority: t.priority,
        status: t.status,
        reportedDate: t.reportedDate,
        resolvedDate: t.resolvedDate,
        reportedBy: t.reportedBy,
      })),
    },
  };
}

/**
 * Enforces the rolling 6-month retention rule:
 * - Determines the latest anchor month (max of current calendar month and newest saved snapshot).
 * - Computes the 6-month cutoff (earliest allowed month = anchor - 5 months).
 * - Permanently deletes any monthly snapshot earlier than the cutoff (and never keeps > 6 months).
 * - Permanently deletes any activity log entries and oxygen check logs belonging to earlier months.
 */
export function pruneHistoryToSixMonths(params: {
  monthlyHistory: MonthlyRecordSnapshot[];
  activityHistory: RecordHistoryLogEntry[];
  oxygenLogs: OxygenCheckLog[];
  referenceDateIso: string;
  maxMonths?: number;
}): {
  monthlyHistory: MonthlyRecordSnapshot[];
  activityHistory: RecordHistoryLogEntry[];
  oxygenLogs: OxygenCheckLog[];
  deletedMonths: string[];
  deletedEntriesCount: number;
  cutoffMonthKey: string;
  anchorMonthKey: string;
} {
  const maxMonths = params.maxMonths ?? HISTORY_RETENTION_MONTHS;
  const currentMonthKey = getMonthKey(params.referenceDateIso);

  // Deduplicate snapshots by monthKey (latest savedAt wins)
  const dedupedMap = new Map<string, MonthlyRecordSnapshot>();
  for (const snap of params.monthlyHistory) {
    if (!snap || typeof snap.monthKey !== 'string') continue;
    const existing = dedupedMap.get(snap.monthKey);
    if (!existing || snap.savedAt >= existing.savedAt) {
      dedupedMap.set(snap.monthKey, snap);
    }
  }

  const allSortedDesc = Array.from(dedupedMap.values()).sort((a, b) =>
    b.monthKey.localeCompare(a.monthKey)
  );

  const newestSnapshotMonth = allSortedDesc[0]?.monthKey || currentMonthKey;
  const anchorMonthKey =
    newestSnapshotMonth > currentMonthKey ? newestSnapshotMonth : currentMonthKey;
  const cutoffMonthKey = shiftMonthKey(anchorMonthKey, -(maxMonths - 1));

  const deletedMonthsSet = new Set<string>();
  const keptSnapshots: MonthlyRecordSnapshot[] = [];

  for (const snap of allSortedDesc) {
    if (snap.monthKey < cutoffMonthKey || keptSnapshots.length >= maxMonths) {
      deletedMonthsSet.add(snap.monthKey);
    } else {
      keptSnapshots.push(snap);
    }
  }

  // Prune activity logs older than cutoffMonthKey
  let deletedEntriesCount = 0;
  const keptActivity: RecordHistoryLogEntry[] = [];
  for (const entry of params.activityHistory) {
    if (!entry || typeof entry.monthKey !== 'string') continue;
    if (entry.monthKey < cutoffMonthKey) {
      deletedEntriesCount += 1;
      deletedMonthsSet.add(entry.monthKey);
    } else {
      keptActivity.push(entry);
    }
  }

  // Prune oxygen check logs older than cutoffMonthKey
  const keptOxygenLogs: OxygenCheckLog[] = [];
  for (const log of params.oxygenLogs) {
    const logMonth = getMonthKey(log.checkedDate);
    if (logMonth < cutoffMonthKey) {
      deletedEntriesCount += 1;
      deletedMonthsSet.add(logMonth);
    } else {
      keptOxygenLogs.push(log);
    }
  }

  // Sort activity newest first & cap to MAX_ACTIVITY_LOGS
  keptActivity.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    monthlyHistory: keptSnapshots,
    activityHistory: keptActivity.slice(0, MAX_ACTIVITY_LOGS),
    oxygenLogs: keptOxygenLogs,
    deletedMonths: Array.from(deletedMonthsSet).sort(),
    deletedEntriesCount,
    cutoffMonthKey,
    anchorMonthKey,
  };
}

export function createHistoryLogEntry(params: {
  date: string;
  module: HistoryModuleTag;
  action: string;
  summary: string;
  actor: string;
}): RecordHistoryLogEntry {
  return {
    id: `hlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: params.date,
    monthKey: getMonthKey(params.date),
    timestamp: new Date().toISOString(),
    module: params.module,
    action: params.action,
    summary: params.summary,
    actor: params.actor,
  };
}

export function createInitialSixMonthHistory(
  data: Pick<
    WardStoreData,
    | 'tasks'
    | 'inventory'
    | 'crashCarts'
    | 'environmentalChecks'
    | 'oxygenCylinders'
    | 'oxygenLogs'
    | 'maintenanceTickets'
    | 'defaultInspector'
  >,
  categories: CategoryMeta[],
  todayIso: string
): {
  monthlyHistory: MonthlyRecordSnapshot[];
  activityHistory: RecordHistoryLogEntry[];
  historyRetentionMeta: HistoryRetentionMeta;
} {
  const windowKeys = getRollingWindowMonthKeys(todayIso, HISTORY_RETENTION_MONTHS);
  const currentMonthKey = windowKeys[windowKeys.length - 1];
  const currentSnap = buildMonthlySnapshot(
    data,
    categories,
    currentMonthKey,
    data.defaultInspector || 'RN Sara Al-Mansoor',
    todayIso,
    true
  );

  // Build realistic prior 5-month archived records so the 6-month rolling window is immediately populated
  const priorStaffPool = ['RN Sara Al-Mansoor', 'RN Khalid Hassan', 'RN Fatima Al-Doseri'];
  const snapshots: MonthlyRecordSnapshot[] = [currentSnap];
  const activityHistory: RecordHistoryLogEntry[] = [
    {
      id: 'hlog-init-current-1',
      date: todayIso,
      monthKey: currentMonthKey,
      timestamp: `${todayIso}T08:30:00.000Z`,
      module: 'Record Archive',
      action: 'Monthly Snapshot Saved',
      summary: `${formatMonthKeyLabel(currentMonthKey)} ward compliance snapshot synced automatically.`,
      actor: data.defaultInspector || 'RN Sara Al-Mansoor',
    },
    {
      id: 'hlog-init-current-2',
      date: todayIso,
      monthKey: currentMonthKey,
      timestamp: `${todayIso}T08:15:00.000Z`,
      module: 'Oxygen Cylinders',
      action: 'Weekly Check Logged',
      summary: 'Cylinder 5J54 verified at 2000 PSI — GOOD / green.',
      actor: 'RN Khalid Hassan',
    },
  ];

  // Add 5 prior months in the 6-month rolling window
  for (let idx = windowKeys.length - 2; idx >= 0; idx -= 1) {
    const mKey = windowKeys[idx];
    const monthsAgo = windowKeys.length - 1 - idx;
    const inspector = priorStaffPool[idx % priorStaffPool.length];
    const [y, m] = mKey.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const monthEndDate = `${mKey}-${String(lastDay).padStart(2, '0')}`;

    const baseTasksTotal = Math.max(1, data.tasks.length);
    const completedForMonth = Math.max(baseTasksTotal - (monthsAgo % 2), baseTasksTotal - 1);
    const followUpForMonth = baseTasksTotal - completedForMonth;
    const envTotal = data.environmentalChecks.length;
    const envAction = Math.max(0, Math.min(3, monthsAgo % 3));
    const envPass = Math.max(0, envTotal - envAction);
    const expiredForMonth = monthsAgo % 3 === 0 ? 1 : 0;
    const expiringForMonth = Math.max(1, (monthsAgo + 2) % 5);
    const lowStockForMonth = Math.max(1, (monthsAgo + 1) % 4);
    const maintResolved = 2 + (monthsAgo % 3);
    const maintOpen = monthsAgo % 2;

    snapshots.push({
      monthKey: mKey,
      label: formatMonthKeyLabel(mKey),
      savedAt: `${monthEndDate}T18:00:00.000Z`,
      savedBy: inspector,
      autoSaved: true,
      summary: {
        tasksCompleted: completedForMonth,
        tasksFollowUp: followUpForMonth,
        tasksTotal: baseTasksTotal,
        inventoryTotal: data.inventory.length,
        expiredCount: expiredForMonth,
        expiringSoonCount: expiringForMonth,
        lowStockCount: lowStockForMonth,
        crashCartsChecked: data.crashCarts.length,
        crashCartsTotal: data.crashCarts.length,
        environmentalPass: envPass,
        environmentalActionNeeded: envAction,
        environmentalTotal: envTotal,
        oxygenCheckedCount: data.oxygenCylinders.length,
        oxygenCriticalCount: monthsAgo === 3 ? 1 : 0,
        oxygenTotal: data.oxygenCylinders.length,
        maintenanceOpen: maintOpen,
        maintenanceResolved: maintResolved,
      },
      details: {
        inventoryByCategory: currentSnap.details.inventoryByCategory.map((cat, cIdx) => ({
          ...cat,
          expired: cIdx === 1 && expiredForMonth > 0 ? 1 : 0,
          expiringSoon: cIdx === (monthsAgo % Math.max(1, currentSnap.details.inventoryByCategory.length)) ? expiringForMonth : 0,
          lowStock: cIdx === 2 ? lowStockForMonth : 0,
        })),
        tasks: data.tasks.map((t, tIdx) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          unit: t.unit,
          frequency: t.frequency,
          status: tIdx < completedForMonth ? 'completed' : 'follow-up',
          lastCompletedDate: `${mKey}-${String(Math.min(lastDay, 12 + (tIdx % 14))).padStart(2, '0')}`,
          lastInspector: priorStaffPool[(idx + tIdx) % priorStaffPool.length],
          dueDate: monthEndDate,
        })),
        inventoryAlerts: currentSnap.details.inventoryAlerts.slice(0, Math.max(2, expiringForMonth + expiredForMonth)).map((a) => ({
          ...a,
          lastCheckedBy: inspector,
        })),
        crashCarts: data.crashCarts.map((c) => ({
          id: c.id,
          cartTitle: c.cartTitle,
          checkDate: `${String(Math.min(lastDay, 24)).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
          lockNumber: c.lockNumber,
          weeklyCheck: true,
          staffNurseName: inspector,
        })),
        environmentalIssues: currentSnap.details.environmentalIssues.slice(0, envAction),
        oxygenLogs: [
          {
            id: `oxl-arch-${mKey}`,
            cylinderCode: data.oxygenCylinders[0]?.cylinderCode || '5J54',
            checkedDate: `${mKey}-15`,
            inspector: 'RN Khalid Hassan',
            pressurePsi: monthsAgo === 3 ? 900 : 2000,
            valvePass: true,
            securedPass: true,
          },
        ],
        maintenanceTickets: data.maintenanceTickets.slice(0, maintResolved + maintOpen).map((t, tIdx) => ({
          id: `${t.id}-${mKey}`,
          title: t.title,
          department: t.department,
          priority: t.priority,
          status: tIdx < maintResolved ? 'Resolved' : 'Open',
          reportedDate: `${mKey}-08`,
          resolvedDate: tIdx < maintResolved ? `${mKey}-19` : null,
          reportedBy: inspector,
        })),
      },
    });

    activityHistory.push({
      id: `hlog-init-${mKey}`,
      date: monthEndDate,
      monthKey: mKey,
      timestamp: `${monthEndDate}T18:00:00.000Z`,
      module: 'Record Archive',
      action: 'Month Closed & Archived',
      summary: `${formatMonthKeyLabel(mKey)} archived (${completedForMonth}/${baseTasksTotal} tasks completed, ${envPass}/${envTotal} env checks passed).`,
      actor: inspector,
    });
  }

  return {
    monthlyHistory: snapshots.sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
    activityHistory: activityHistory.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    historyRetentionMeta: {
      retentionMonths: HISTORY_RETENTION_MONTHS,
      lastPrunedAt: new Date().toISOString(),
      lastDeletedMonths: [],
      lastDeletedEntriesCount: 0,
    },
  };
}
