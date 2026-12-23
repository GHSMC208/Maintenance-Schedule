import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  History,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PermissionLevel } from '../types/auth';
import type {
  HistoryModuleTag,
  HistoryRetentionMeta,
  MonthlyRecordSnapshot,
  RecordHistoryLogEntry,
} from '../types/ward';
import { downloadTextFile, escapeCsvCell, formatShortDate, getTodayIso } from '../utils/dateUtils';
import {
  formatMonthKeyLabel,
  formatMonthKeyShort,
  getMonthKey,
  HISTORY_RETENTION_MONTHS,
  shiftMonthKey,
} from '../utils/historyRetention';

interface RecordHistoryViewProps {
  wardName: string;
  defaultInspector: string;
  permission?: PermissionLevel;
  monthlyHistory: MonthlyRecordSnapshot[];
  activityHistory: RecordHistoryLogEntry[];
  retentionMeta?: HistoryRetentionMeta;
  onSaveSnapshot: (
    targetMonthKey?: string,
    actor?: string
  ) => { monthKey: string; deletedMonths: string[] };
  onRunCleanup: (actor?: string) => { deletedMonths: string[]; deletedEntriesCount: number };
  onDeleteMonth: (monthKey: string, actor?: string) => void;
}

type HistoryTab = 'overview' | 'operations' | 'activity';

const MODULE_OPTIONS: Array<'ALL' | HistoryModuleTag> = [
  'ALL',
  'Ward Tasks',
  'Inventory & Expiry',
  'Crash Cart',
  'Pharmacy Forms',
  'Environmental & Fire',
  'Oxygen Cylinders',
  'Maintenance',
  'Record Archive',
];

export function RecordHistoryView({
  wardName,
  defaultInspector,
  permission = 'view',
  monthlyHistory,
  activityHistory,
  retentionMeta,
  onSaveSnapshot,
  onRunCleanup,
  onDeleteMonth,
}: RecordHistoryViewProps) {
  const today = getTodayIso();
  const currentMonthKey = getMonthKey(today);
  const canEdit = permission === 'edit' || permission === 'full';
  const canFull = permission === 'full';

  // Chronological order (oldest -> newest) for the 6-month timeline bar
  const sortedMonthsAsc = useMemo(
    () => [...monthlyHistory].sort((a, b) => a.monthKey.localeCompare(b.monthKey)),
    [monthlyHistory]
  );

  const latestMonthKey =
    sortedMonthsAsc[sortedMonthsAsc.length - 1]?.monthKey || currentMonthKey;
  const oldestMonthKey = sortedMonthsAsc[0]?.monthKey || currentMonthKey;

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(latestMonthKey);
  const [activeTab, setActiveTab] = useState<HistoryTab>('overview');
  const [activitySearch, setActivitySearch] = useState('');
  const [activityModuleFilter, setActivityModuleFilter] = useState<'ALL' | HistoryModuleTag>('ALL');
  const [activityScope, setActivityScope] = useState<'selected-month' | 'all-6-months'>(
    'all-6-months'
  );

  // Admin: archive a specific / next month modal
  const [showArchiveMonthModal, setShowArchiveMonthModal] = useState(false);
  const [archiveMonthInput, setArchiveMonthInput] = useState(() =>
    shiftMonthKey(latestMonthKey, 1)
  );

  // Inline feedback banner & inline delete confirmation
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'emerald' | 'amber';
    message: string;
  } | null>(null);
  const [confirmDeleteMonth, setConfirmDeleteMonth] = useState<string | null>(null);

  const selectedSnapshot = useMemo(() => {
    return (
      monthlyHistory.find((m) => m.monthKey === selectedMonthKey) ||
      sortedMonthsAsc[sortedMonthsAsc.length - 1] ||
      null
    );
  }, [monthlyHistory, selectedMonthKey, sortedMonthsAsc]);

  const effectiveSelectedKey = selectedSnapshot?.monthKey || latestMonthKey;

  const filteredActivity = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return activityHistory.filter((entry) => {
      if (activityScope === 'selected-month' && entry.monthKey !== effectiveSelectedKey) {
        return false;
      }
      if (activityModuleFilter !== 'ALL' && entry.module !== activityModuleFilter) {
        return false;
      }
      if (q) {
        return (
          entry.action.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q) ||
          entry.actor.toLowerCase().includes(q) ||
          entry.module.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    activityHistory,
    activityScope,
    effectiveSelectedKey,
    activityModuleFilter,
    activitySearch,
  ]);

  const handleSaveCurrentMonth = () => {
    const res = onSaveSnapshot(currentMonthKey, defaultInspector);
    setSelectedMonthKey(res.monthKey);
    if (res.deletedMonths.length > 0) {
      setFeedbackBanner({
        tone: 'amber',
        message: `Saved ${formatMonthKeyLabel(res.monthKey)}. Auto-deleted earlier month(s) outside the 6-month limit: ${res.deletedMonths.map(formatMonthKeyLabel).join(', ')}.`,
      });
    } else {
      setFeedbackBanner({
        tone: 'emerald',
        message: `${formatMonthKeyLabel(res.monthKey)} snapshot updated inside the 6-month record archive.`,
      });
    }
  };

  const handleOpenArchiveModal = () => {
    setArchiveMonthInput(shiftMonthKey(latestMonthKey, 1));
    setShowArchiveMonthModal(true);
  };

  const handleConfirmArchiveMonth = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(archiveMonthInput)) return;
    const predictedDrop =
      sortedMonthsAsc.length >= HISTORY_RETENTION_MONTHS &&
      !sortedMonthsAsc.some((m) => m.monthKey === archiveMonthInput) &&
      archiveMonthInput > oldestMonthKey
        ? sortedMonthsAsc[0].monthKey
        : null;

    const res = onSaveSnapshot(archiveMonthInput, defaultInspector);
    setSelectedMonthKey(res.monthKey);
    setShowArchiveMonthModal(false);

    const droppedList =
      res.deletedMonths.length > 0
        ? res.deletedMonths
        : predictedDrop
          ? [predictedDrop]
          : [];

    if (droppedList.length > 0) {
      setFeedbackBanner({
        tone: 'amber',
        message: `Archived ${formatMonthKeyLabel(res.monthKey)}. Earlier month data automatically deleted to maintain the 6-month retention limit: ${droppedList.map(formatMonthKeyLabel).join(', ')}.`,
      });
    } else {
      setFeedbackBanner({
        tone: 'emerald',
        message: `Archived ${formatMonthKeyLabel(res.monthKey)} into the 6-month record history.`,
      });
    }
  };

  const handleRunCleanup = () => {
    const res = onRunCleanup(defaultInspector);
    if (res.deletedMonths.length > 0 || res.deletedEntriesCount > 0) {
      setFeedbackBanner({
        tone: 'amber',
        message: `6-month cleanup complete: deleted ${res.deletedMonths.map(formatMonthKeyLabel).join(', ') || 'expired records'} (${res.deletedEntriesCount} older log entries removed).`,
      });
    } else {
      setFeedbackBanner({
        tone: 'emerald',
        message: `Verified: all ${sortedMonthsAsc.length} stored month(s) and ${activityHistory.length} log entries are within the active 6-month window.`,
      });
    }
  };

  const handleExportMonthCsv = () => {
    if (!selectedSnapshot) return;
    const rows: string[] = [];
    rows.push(
      ['Section', 'Item / Title', 'Category / Dept', 'Status / Qty', 'Date', 'Staff / Notes']
        .map(escapeCsvCell)
        .join(',')
    );

    for (const cat of selectedSnapshot.details.inventoryByCategory) {
      rows.push(
        [
          'Inventory Summary',
          cat.categoryLabel,
          cat.categoryId,
          `Total ${cat.total} | Expired ${cat.expired} | Expiring ${cat.expiringSoon} | Low ${cat.lowStock}`,
          selectedSnapshot.monthKey,
          selectedSnapshot.savedBy,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    for (const task of selectedSnapshot.details.tasks) {
      rows.push(
        [
          'Schedule Task',
          task.title,
          `${task.category} (${task.unit})`,
          task.status,
          task.lastCompletedDate || task.dueDate,
          task.lastInspector || '—',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    for (const alert of selectedSnapshot.details.inventoryAlerts) {
      rows.push(
        [
          'Inventory Alert',
          alert.name,
          `${alert.categoryLabel} (${alert.unit})`,
          `${alert.issue} (Qty ${alert.quantity}/${alert.parLevel})`,
          alert.expiryDate || '—',
          alert.lastCheckedBy,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    for (const ticket of selectedSnapshot.details.maintenanceTickets) {
      rows.push(
        [
          'Maintenance Ticket',
          ticket.title,
          ticket.department,
          `${ticket.status} (${ticket.priority})`,
          ticket.reportedDate,
          ticket.reportedBy,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    downloadTextFile(
      `ward208-record-history-${selectedSnapshot.monthKey}.csv`,
      rows.join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const windowSpanLabel =
    sortedMonthsAsc.length > 0
      ? `${formatMonthKeyShort(sortedMonthsAsc[0].monthKey)} – ${formatMonthKeyShort(
          sortedMonthsAsc[sortedMonthsAsc.length - 1].monthKey
        )}`
      : formatMonthKeyShort(currentMonthKey);

  return (
    <div className="space-y-6">
      {/* Screen Header Banner */}
      <section className="no-print rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-100 text-xs font-medium uppercase tracking-wider">
              <History className="w-4 h-4" />
              Rolling 6-Month Retention Archive · Ward 208
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              6-Month Record History &amp; Auto-Cleanup
            </h2>
            <p className="text-sm text-emerald-50/95 max-w-2xl">
              Maintains the most recent <strong>6 months</strong> of ward audit snapshots and
              activity logs ({windowSpanLabel}). When a new month is recorded beyond 6 months, the
              earliest month&apos;s data is automatically deleted.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={handleSaveCurrentMonth}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                Save {formatMonthKeyShort(currentMonthKey)} Snapshot
              </button>
            )}
            {canFull && (
              <>
                <button
                  type="button"
                  onClick={handleOpenArchiveModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white ring-1 ring-white/30 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Archive New Month
                </button>
                <button
                  type="button"
                  onClick={handleRunCleanup}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white ring-1 ring-white/30 text-xs font-semibold transition-colors cursor-pointer"
                  title="Delete any record older than the 6-month retention window"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Run Cleanup
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleExportMonthCsv}
              disabled={!selectedSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white ring-1 ring-white/30 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!selectedSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/25 hover:bg-slate-900/35 text-white ring-1 ring-white/25 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {/* Retention Policy Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">Retention Limit</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {HISTORY_RETENTION_MONTHS} Months Rolling
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">Months Archived</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {sortedMonthsAsc.length} / {HISTORY_RETENTION_MONTHS}
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">Activity Entries (6 Mo)</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
              {activityHistory.length} logs
            </div>
          </div>
          <div className="rounded-lg bg-white/15 backdrop-blur-sm px-3.5 py-2.5 ring-1 ring-white/20">
            <div className="text-[11px] text-emerald-100 font-medium">
              Auto-Delete Policy
            </div>
            <div className="text-sm font-semibold text-white mt-0.5 truncate">
              {retentionMeta?.lastDeletedMonths && retentionMeta.lastDeletedMonths.length > 0
                ? `Deleted ${retentionMeta.lastDeletedMonths.map(formatMonthKeyShort).join(', ')}`
                : 'Active · Earliest drops after 6 mo'}
            </div>
          </div>
        </div>
      </section>

      {/* Action Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`no-print px-4 py-3 rounded-lg border flex items-center justify-between gap-3 text-xs ${
            feedbackBanner.tone === 'amber'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {feedbackBanner.tone === 'amber' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            {feedbackBanner.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 6-Month Rolling Timeline Cards */}
      <section className="no-print space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            6-Month Rolling Window (Oldest &rarr; Latest)
          </h3>
          <span className="text-[11px] text-slate-500">
            Select any month to inspect its full archived ward audit
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {sortedMonthsAsc.map((snap, idx) => {
            const isSelected = snap.monthKey === effectiveSelectedKey;
            const isOldest = idx === 0 && sortedMonthsAsc.length >= HISTORY_RETENTION_MONTHS;
            const isCurrent = snap.monthKey === currentMonthKey;
            const taskPct =
              snap.summary.tasksTotal > 0
                ? Math.round((snap.summary.tasksCompleted / snap.summary.tasksTotal) * 100)
                : 0;
            const envPct =
              snap.summary.environmentalTotal > 0
                ? Math.round(
                    (snap.summary.environmentalPass / snap.summary.environmentalTotal) * 100
                  )
                : 0;

            return (
              <button
                key={snap.monthKey}
                type="button"
                onClick={() => setSelectedMonthKey(snap.monthKey)}
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50/90 border-emerald-400 ring-2 ring-emerald-500/25 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-sm font-semibold ${
                      isSelected ? 'text-emerald-950' : 'text-slate-900'
                    }`}
                  >
                    {formatMonthKeyShort(snap.monthKey)}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                      Current
                    </span>
                  )}
                  {!isCurrent && isOldest && (
                    <span
                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200"
                      title="Next month to be automatically deleted after 6 months"
                    >
                      Oldest
                    </span>
                  )}
                </div>

                <div className="mt-2.5 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Tasks Done</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {snap.summary.tasksCompleted}/{snap.summary.tasksTotal} ({taskPct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Env &amp; Fire</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                      {envPct}% pass
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Expiry Alerts</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        snap.summary.expiredCount > 0
                          ? 'text-rose-700'
                          : snap.summary.expiringSoonCount > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {snap.summary.expiredCount} exp · {snap.summary.expiringSoonCount} soon
                    </span>
                  </div>
                </div>

                {isOldest && (
                  <div className="mt-2 pt-1.5 border-t border-amber-200/80 text-[10px] font-medium text-amber-800">
                    Auto-deletes on next month rollover
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Month Detailed Record & Print Area */}
      {selectedSnapshot && (
        <section className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
          {/* Official Print-Only A4 Header */}
          <div className="hidden print:block px-6 pt-4 pb-3 border-b-2 border-slate-900">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold text-slate-950">
                  Monthly Record History Audit Report — {selectedSnapshot.label}
                </h1>
                <p className="text-xs text-slate-700">
                  {wardName} (Ward 208) · 6-Month Rolling Archive Window ({windowSpanLabel})
                </p>
              </div>
              <div className="text-right text-xs text-slate-700 font-mono">
                <div>Printed: {formatShortDate(today)}</div>
                <div>Archived By: {selectedSnapshot.savedBy}</div>
              </div>
            </div>
          </div>

          {/* Selected Month Header Bar */}
          <div className="no-print px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-semibold text-slate-900">
                  {selectedSnapshot.label} — Ward Record Archive
                </h3>
                <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {selectedSnapshot.monthKey}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Last saved {formatShortDate(selectedSnapshot.savedAt.slice(0, 10))} by{' '}
                <span className="font-medium text-slate-700">{selectedSnapshot.savedBy}</span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200">
                {(
                  [
                    { id: 'overview', label: 'Summary & Inventory' },
                    { id: 'operations', label: 'Tasks & Rounds' },
                    { id: 'activity', label: `Activity Log (${activityHistory.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {canFull && (
                confirmDeleteMonth === selectedSnapshot.monthKey ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-rose-50 border border-rose-200 text-xs">
                    <span className="text-rose-800 font-medium">Delete month?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMonth(selectedSnapshot.monthKey, defaultInspector);
                        setConfirmDeleteMonth(null);
                        setFeedbackBanner({
                          tone: 'amber',
                          message: `Deleted ${selectedSnapshot.label} record archive and its monthly logs.`,
                        });
                      }}
                      className="font-semibold text-rose-700 hover:underline cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMonth(null)}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMonth(selectedSnapshot.monthKey)}
                    className="p-2 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                    title={`Delete ${selectedSnapshot.label} archived record`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )
              )}
            </div>
          </div>

          {/* KPI Summary Row (Always visible on screen Overview & when Printing) */}
          <div
            className={`p-5 border-b border-slate-100 ${
              activeTab === 'activity' ? 'hidden print:block' : ''
            }`}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500 font-medium">Tasks Completed</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {selectedSnapshot.summary.tasksCompleted}/{selectedSnapshot.summary.tasksTotal}
                </div>
                <div className="text-[11px] text-amber-700">
                  {selectedSnapshot.summary.tasksFollowUp} follow-up
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500 font-medium">Inventory Tracked</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {selectedSnapshot.summary.inventoryTotal}
                </div>
                <div className="text-[11px] text-slate-600">
                  {selectedSnapshot.summary.lowStockCount} below par
                </div>
              </div>
              <div className="rounded-lg border border-rose-200/80 bg-rose-50/50 p-3">
                <div className="text-[11px] text-rose-700 font-medium">Expiry Alerts</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-rose-800 mt-0.5">
                  {selectedSnapshot.summary.expiredCount} / {selectedSnapshot.summary.expiringSoonCount}
                </div>
                <div className="text-[11px] text-rose-700">Expired / Soon</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500 font-medium">Crash Carts</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {selectedSnapshot.summary.crashCartsChecked}/{selectedSnapshot.summary.crashCartsTotal}
                </div>
                <div className="text-[11px] text-emerald-700">Weekly verified</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500 font-medium">Env &amp; Fire Round</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-emerald-800 mt-0.5">
                  {selectedSnapshot.summary.environmentalPass}/{selectedSnapshot.summary.environmentalTotal}
                </div>
                <div className="text-[11px] text-orange-700">
                  {selectedSnapshot.summary.environmentalActionNeeded} action needed
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500 font-medium">Maintenance</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {selectedSnapshot.summary.maintenanceOpen} open
                </div>
                <div className="text-[11px] text-emerald-700">
                  {selectedSnapshot.summary.maintenanceResolved} resolved
                </div>
              </div>
            </div>
          </div>

          {/* TAB 1: OVERVIEW & INVENTORY BREAKDOWN */}
          <div className={`p-5 space-y-6 ${activeTab !== 'overview' ? 'hidden print:block' : ''}`}>
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                Inventory &amp; Expiry Summary by Category ({selectedSnapshot.label})
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5 text-right">Total Items</th>
                      <th className="px-4 py-2.5 text-right">Expired</th>
                      <th className="px-4 py-2.5 text-right">Expiring (&le;30d)</th>
                      <th className="px-4 py-2.5 text-right">Below Par</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedSnapshot.details.inventoryByCategory.map((cat) => (
                      <tr key={cat.categoryId} className="hover:bg-slate-50/60">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {cat.categoryLabel}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {cat.total}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                            cat.expired > 0 ? 'text-rose-700' : 'text-slate-400'
                          }`}
                        >
                          {cat.expired}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                            cat.expiringSoon > 0 ? 'text-amber-700' : 'text-slate-400'
                          }`}
                        >
                          {cat.expiringSoon}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                            cat.lowStock > 0 ? 'text-orange-700' : 'text-slate-400'
                          }`}
                        >
                          {cat.lowStock}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedSnapshot.details.inventoryAlerts.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                  Flagged Expiry &amp; Low-Stock Items ({selectedSnapshot.details.inventoryAlerts.length})
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                        <th className="px-4 py-2.5">Item</th>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Unit</th>
                        <th className="px-4 py-2.5 text-right">Qty / Par</th>
                        <th className="px-4 py-2.5">Expiry Date</th>
                        <th className="px-4 py-2.5">Flag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSnapshot.details.inventoryAlerts.slice(0, 25).map((alert) => (
                        <tr key={`${alert.id}-${alert.issue}`}>
                          <td className="px-4 py-2 font-medium text-slate-900">{alert.name}</td>
                          <td className="px-4 py-2 text-slate-600">{alert.categoryLabel}</td>
                          <td className="px-4 py-2 text-slate-600">{alert.unit}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-700">
                            {alert.quantity} / {alert.parLevel}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-slate-700">
                            {alert.expiryDate ? formatShortDate(alert.expiryDate) : '—'}
                          </td>
                          <td className="px-4 py-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                                alert.issue === 'Expired'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : alert.issue === 'Expiring Soon'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-orange-50 text-orange-800 border border-orange-200'
                              }`}
                            >
                              {alert.issue}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* TAB 2: TASKS, ROUNDS & MAINTENANCE */}
          <div className={`p-5 space-y-6 ${activeTab !== 'operations' ? 'hidden print:block' : ''}`}>
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2.5 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-teal-600" />
                Ward Schedule Tasks ({selectedSnapshot.details.tasks.length})
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <th className="px-4 py-2.5">Task</th>
                      <th className="px-4 py-2.5">Frequency</th>
                      <th className="px-4 py-2.5">Unit</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Last Checked</th>
                      <th className="px-4 py-2.5">Inspector</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedSnapshot.details.tasks.map((task) => (
                      <tr key={task.id}>
                        <td className="px-4 py-2 font-medium text-slate-900">{task.title}</td>
                        <td className="px-4 py-2 capitalize text-slate-600">{task.frequency}</td>
                        <td className="px-4 py-2 text-slate-600">{task.unit}</td>
                        <td className="px-4 py-2">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                              task.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : task.status === 'follow-up'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {task.status}
                          </span>
                        </td>
                        <td className="px-4 py-2 font-mono tabular-nums text-slate-600">
                          {formatShortDate(task.lastCompletedDate)}
                        </td>
                        <td className="px-4 py-2 text-slate-700">{task.lastInspector || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Crash Carts Archived Summary */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  Crash Carts Snapshot ({selectedSnapshot.details.crashCarts.length})
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {selectedSnapshot.details.crashCarts.map((cart) => (
                    <div
                      key={cart.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{cart.cartTitle}</div>
                        <div className="text-[11px] text-slate-500">
                          Lock: <span className="font-mono">{cart.lockNumber || '—'}</span> ·{' '}
                          {cart.staffNurseName || 'Staff RN'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono tabular-nums text-[11px] text-slate-600">
                          {cart.checkDate}
                        </div>
                        <span
                          className={`text-[10px] font-semibold ${
                            cart.weeklyCheck ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {cart.weeklyCheck ? 'Verified' : 'Pending'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Maintenance Tickets Snapshot */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  Maintenance Tickets ({selectedSnapshot.details.maintenanceTickets.length})
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {selectedSnapshot.details.maintenanceTickets.length === 0 ? (
                    <div className="px-4 py-6 text-center text-slate-500">
                      No maintenance tickets recorded in this month.
                    </div>
                  ) : (
                    selectedSnapshot.details.maintenanceTickets.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {ticket.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ticket.department} · {formatShortDate(ticket.reportedDate)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                            ticket.status === 'Resolved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ticket.priority === 'Urgent'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* TAB 3: 6-MONTH ACTIVITY LOG */}
          {activeTab === 'activity' && (
            <div className="no-print p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={activitySearch}
                      onChange={(e) => setActivitySearch(e.target.value)}
                      placeholder="Search logs, staff, actions..."
                      className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600 w-56"
                    />
                  </div>
                  <select
                    value={activityModuleFilter}
                    onChange={(e) =>
                      setActivityModuleFilter(e.target.value as 'ALL' | HistoryModuleTag)
                    }
                    aria-label="Filter logs by module"
                    className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {MODULE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'ALL' ? 'All Modules' : opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setActivityScope('all-6-months')}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      activityScope === 'all-6-months'
                        ? 'bg-white text-emerald-800 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    All 6 Months
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityScope('selected-month')}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      activityScope === 'selected-month'
                        ? 'bg-white text-emerald-800 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {formatMonthKeyShort(effectiveSelectedKey)} Only
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Module</th>
                      <th className="px-4 py-2.5">Action</th>
                      <th className="px-4 py-2.5">Details</th>
                      <th className="px-4 py-2.5">Staff / Actor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredActivity.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          No activity log entries match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredActivity.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {formatShortDate(entry.date)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                              {entry.module}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                            {entry.action}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">{entry.summary}</td>
                          <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                            {entry.actor}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Print-Only Copyright Footer */}
          <div className="hidden print:flex items-center justify-between px-6 py-3 border-t border-slate-300 text-[11px] text-slate-600">
            <span>&copy; {new Date().getFullYear()} Ward 208. All rights reserved.</span>
            <span>6-Month Rolling Record History</span>
          </div>
        </section>
      )}

      {/* Archive New Month Modal (Admin Only) */}
      {showArchiveMonthModal && canFull && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-emerald-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white">
              <h3 className="text-base font-semibold">Archive Monthly Record Snapshot</h3>
              <p className="text-xs text-emerald-50/95 mt-0.5">
                Record history holds a maximum of 6 months; older months are automatically deleted.
              </p>
            </div>
            <form onSubmit={handleConfirmArchiveMonth} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Month (YYYY-MM)
                </label>
                <input
                  type="month"
                  required
                  value={archiveMonthInput}
                  onChange={(e) => setArchiveMonthInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {sortedMonthsAsc.length >= HISTORY_RETENTION_MONTHS &&
                !sortedMonthsAsc.some((m) => m.monthKey === archiveMonthInput) &&
                archiveMonthInput > oldestMonthKey && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Archiving <strong>{formatMonthKeyLabel(archiveMonthInput)}</strong> will
                      exceed the 6-month limit and automatically delete{' '}
                      <strong>{formatMonthKeyLabel(oldestMonthKey)}</strong> (earliest month).
                    </span>
                  </div>
                )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowArchiveMonthModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                >
                  Archive Month
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
