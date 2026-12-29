import type { InventoryItem, OxygenCylinder, ScheduleTask } from '../types/ward';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

export function addDaysIso(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function addMonthsIso(dateIso: string, months: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, d));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

const MONTH_NAME_TO_NUMBER: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function expandYear(rawYear: number): number {
  return rawYear < 100 ? 2000 + rawYear : rawYear;
}

/**
 * Formats a year & month (or YYYY-MM / "November 2026" string) strictly as mm/yyyy.
 */
export function formatMonthYear(yearOrRaw: number | string, month?: number): string {
  if (typeof yearOrRaw === 'number' && typeof month === 'number') {
    const safeM = Math.max(1, Math.min(12, Math.trunc(month)));
    return `${String(safeM).padStart(2, '0')}/${yearOrRaw}`;
  }
  const raw = String(yearOrRaw || '').trim();
  if (!raw) return '';

  const isoYm = raw.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (isoYm) {
    return `${String(Number(isoYm[2])).padStart(2, '0')}/${isoYm[1]}`;
  }

  const slashMy = raw.match(/^(\d{1,2})\s*[/-]\s*(\d{2,4})$/);
  if (slashMy) {
    const m = Number(slashMy[1]);
    const y = expandYear(Number(slashMy[2]));
    if (m >= 1 && m <= 12 && y >= 2000 && y <= 2099) {
      return `${String(m).padStart(2, '0')}/${y}`;
    }
  }

  const nameYear = raw.match(/^([A-Za-z]+)\.?\s+(\d{4})$/);
  if (nameYear) {
    const m = MONTH_NAME_TO_NUMBER[nameYear[1].toLowerCase()];
    if (m) {
      return `${String(m).padStart(2, '0')}/${nameYear[2]}`;
    }
  }

  return raw;
}

/**
 * Normalizes embedded date tokens inside free-text strings (e.g., Crash Cart slots,
 * Blood Trolley / Prep Room expiry strings) to strict dd/mm/yyyy or mm/yyyy.
 */
export function normalizeDatesInText(raw: string | null | undefined): string {
  if (!raw) return '';
  let text = String(raw);

  // 0. Named Month + Year (e.g. "November 2026" or "Nov 2026") -> mm/yyyy
  text = text.replace(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{4})\b/gi,
    (match, monStr, yearStr) => {
      const m = MONTH_NAME_TO_NUMBER[monStr.toLowerCase()];
      return m ? `${String(m).padStart(2, '0')}/${yearStr}` : match;
    }
  );

  // 1. ISO YYYY-MM-DD -> dd/mm/yyyy
  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_m, y, mo, d) => {
    const mNum = Number(mo);
    const dNum = Number(d);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${d}/${mo}/${y}`;
    }
    return _m;
  });

  // 2. Full d/m/yy, d-m-yy, d/m/yyyy, d-m-yyyy, d / m / yyyy -> dd/mm/yyyy
  text = text.replace(
    /(?<![\d/.-])(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{2,4})(?![\d/.-])/g,
    (match, dStr, mStr, yStr) => {
      const d = Number(dStr);
      const m = Number(mStr);
      const rawY = Number(yStr);
      const validYear =
        (yStr.length === 4 && rawY >= 2000 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12 && validYear) {
        const y = expandYear(rawY);
        return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
      }
      return match;
    }
  );

  // 3. Month-Year m/yyyy, m-yyyy, m/yy, m-yy -> mm/yyyy (not preceded by a digit+separator)
  text = text.replace(
    /(?<![\d/.-])(\d{1,2})\s*[/-]\s*(\d{2,4})(?![\d/.-])/g,
    (match, mStr, yStr) => {
      const m = Number(mStr);
      const rawY = Number(yStr);
      const validYear =
        (yStr.length === 4 && rawY >= 2000 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      if (m >= 1 && m <= 12 && validYear) {
        const y = expandYear(rawY);
        return `${String(m).padStart(2, '0')}/${y}`;
      }
      return match;
    }
  );

  // Ensure clean spacing after commas between multiple normalized dates (e.g., "09/2029,04/2030")
  text = text.replace(/(\d{4}),(\d{2}\/)/g, '$1, $2');

  return text;
}

/**
 * Formats an ISO date (YYYY-MM-DD), ISO month (YYYY-MM), or date string as dd/mm/yyyy or mm/yyyy.
 * Returns '' when empty/null.
 */
export function formatSlashDate(dateIso: string | null | undefined): string {
  if (!dateIso) return '';
  const trimmed = dateIso.trim();
  if (!trimmed) return '';

  const isoFull = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (isoFull) {
    return `${isoFull[3]}/${isoFull[2]}/${isoFull[1]}`;
  }

  const isoYm = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (isoYm) {
    return `${isoYm[2]}/${isoYm[1]}`;
  }

  return normalizeDatesInText(trimmed);
}

/**
 * Formats any date string strictly as dd/mm/yyyy (or mm/yyyy for month keys).
 * Returns '—' when empty/null.
 */
export function formatShortDate(dateIso: string | null | undefined): string {
  const formatted = formatSlashDate(dateIso);
  return formatted || '—';
}

/**
 * Formats an ISO timestamp or Date as "dd/mm/yyyy HH:mm".
 */
export function formatDateTime(isoOrDate: string | Date): string {
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) {
    return typeof isoOrDate === 'string' ? formatShortDate(isoOrDate) : '—';
  }
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

/**
 * Parses a user-entered dd/mm/yyyy (or mm/yyyy when allowMonthYear is true) into canonical YYYY-MM-DD.
 * Returns null if invalid.
 */
export function parseDisplayDateToIso(
  input: string,
  allowMonthYear = false
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
      return clampDayToMonth(y, m, d);
    }
    return null;
  }

  const dmyMatch = trimmed.match(/^(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{2,4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = expandYear(Number(dmyMatch[3]));
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
      return clampDayToMonth(y, m, d);
    }
    return null;
  }

  if (allowMonthYear) {
    const myMatch = trimmed.match(/^(\d{1,2})\s*[/-]\s*(\d{2,4})$/);
    if (myMatch) {
      const m = Number(myMatch[1]);
      const y = expandYear(Number(myMatch[2]));
      if (m >= 1 && m <= 12 && y >= 1900 && y <= 2100) {
        const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
        return clampDayToMonth(y, m, lastDay);
      }
    }
  }

  return null;
}


export type ExpiryState = 'expired' | 'expiring-soon' | 'valid' | 'none';

export function getExpiryStatus(
  expiryDate: string | null | undefined,
  todayIso: string
): { state: ExpiryState; daysLeft: number | null; label: string } {
  if (!expiryDate) {
    return { state: 'none', daysLeft: null, label: 'No Expiry' };
  }
  const diff = daysBetween(todayIso, expiryDate);
  if (diff < 0) {
    return {
      state: 'expired',
      daysLeft: diff,
      label: `Expired ${Math.abs(diff)}d ago`,
    };
  }
  if (diff === 0) {
    return { state: 'expired', daysLeft: 0, label: 'Expires Today' };
  }
  if (diff <= 30) {
    return {
      state: 'expiring-soon',
      daysLeft: diff,
      label: `Expires in ${diff}d`,
    };
  }
  return { state: 'valid', daysLeft: diff, label: `Valid (${diff}d)` };
}

export function getTaskDueState(
  task: ScheduleTask,
  todayIso: string
): { state: 'overdue' | 'due-soon' | 'scheduled' | 'follow-up'; daysLeft: number; label: string } {
  if (task.status === 'follow-up') {
    return { state: 'follow-up', daysLeft: daysBetween(todayIso, task.dueDate), label: 'Follow-Up Needed' };
  }
  const diff = daysBetween(todayIso, task.dueDate);
  if (diff < 0) {
    return {
      state: 'overdue',
      daysLeft: diff,
      label: `Overdue by ${Math.abs(diff)}d`,
    };
  }
  if (diff === 0) {
    return { state: 'due-soon', daysLeft: 0, label: 'Due Today' };
  }
  if (diff <= 3) {
    return { state: 'due-soon', daysLeft: diff, label: `Due in ${diff}d` };
  }
  return { state: 'scheduled', daysLeft: diff, label: `Due in ${diff}d` };
}

export function getCylinderPressureState(cylinder: OxygenCylinder): {
  state: 'critical' | 'warning' | 'nominal';
  label: string;
  pct: number;
} {
  const pct = Math.max(0, Math.min(100, Math.round((cylinder.pressurePsi / 2000) * 100)));
  if (cylinder.pressurePsi < cylinder.minThresholdPsi) {
    return { state: 'critical', label: 'Refill / Replace Now', pct };
  }
  if (cylinder.pressurePsi < 1200) {
    return { state: 'warning', label: 'Replace Soon', pct };
  }
  return { state: 'nominal', label: 'Full / Ready', pct };
}

export function isItemAttentionNeeded(item: InventoryItem, todayIso: string): boolean {
  const exp = getExpiryStatus(item.expiryDate, todayIso);
  if (exp.state === 'expired' || exp.state === 'expiring-soon') return true;
  if (item.quantity < item.parLevel) return true;
  if (item.equipmentStatus && item.equipmentStatus !== 'Operational') return true;
  if (item.nextPmDate) {
    const pmDiff = daysBetween(todayIso, item.nextPmDate);
    if (pmDiff <= 14) return true;
  }
  return false;
}

export function isStoreItemNearExpiry(
  item: InventoryItem,
  todayIso: string,
  monthsWindow: 1 | 3 | 6 = 3
): boolean {
  const cutoffIso = addMonthsIso(todayIso, monthsWindow);
  const d1 = item.expiryDate?.trim();
  const d2 = item.secondExpiryDate?.trim();
  return Boolean((d1 && d1 <= cutoffIso) || (d2 && d2 <= cutoffIso));
}

export function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function clampDayToMonth(year: number, month: number, day: number): string {
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(day, maxDay));
  return `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function normalizeYear(rawYear: number): number {
  return rawYear < 100 ? 2000 + rawYear : rawYear;
}

export function parseCrashCartReferenceDate(checkDateStr: string): string {
  const m = checkDateStr.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{2,4})/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = normalizeYear(Number(m[3]));
    if (mo >= 1 && mo <= 12 && y >= 2000 && y <= 2100) {
      return clampDayToMonth(y, mo, d);
    }
  }
  return getTodayIso();
}

export function extractIsoDatesFromSlot(slotValue: string): string[] {
  const text = slotValue.trim();
  if (!text) return [];
  const upper = text.toUpperCase();
  if (upper === 'NA' || upper === 'NIL' || upper === 'NILL') return [];

  const results: string[] = [];

  // 1. Match full DD-MM-YYYY or DD/MM/YYYY or DD-MM-YY
  const fullRe = /(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{2,4})/g;
  const remainder = text.replace(fullRe, (_match, dStr, mStr, yStr) => {
    const d = Number(dStr);
    const mo = Number(mStr);
    const y = normalizeYear(Number(yStr));
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2020 && y <= 2045) {
      results.push(clampDayToMonth(y, mo, d));
    }
    return ' ';
  });

  // 2. Match MM-YYYY or MM/YYYY or MM-YY in remaining text (month-year expiry means end of that month)
  const myRe = /\b(\d{1,2})\s*[/-]\s*(\d{2,4})\b/g;
  let m: RegExpExecArray | null;
  while ((m = myRe.exec(remainder)) !== null) {
    const mo = Number(m[1]);
    const y = normalizeYear(Number(m[2]));
    if (mo >= 1 && mo <= 12 && y >= 2020 && y <= 2045) {
      const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      results.push(clampDayToMonth(y, mo, lastDay));
    }
  }

  return results;
}

export type CrashCartExpirySeverity = 'expired' | 'near-3m' | 'ok';

export function getCrashCartSlotExpirySeverity(
  slotValue: string,
  referenceDateIso: string
): CrashCartExpirySeverity {
  const dates = extractIsoDatesFromSlot(slotValue);
  if (dates.length === 0) return 'ok';

  // End of the 3rd calendar month from the reference date (e.g., Nov 2026 -> Feb 28, 2027)
  const [ry, rm] = referenceDateIso.split('-').map(Number);
  const cutoffDate = new Date(Date.UTC(ry, rm - 1 + 3 + 1, 0));
  const cutoffIso = `${cutoffDate.getUTCFullYear()}-${String(cutoffDate.getUTCMonth() + 1).padStart(2, '0')}-${String(cutoffDate.getUTCDate()).padStart(2, '0')}`;

  let worst: CrashCartExpirySeverity = 'ok';
  for (const iso of dates) {
    if (iso < referenceDateIso) {
      return 'expired';
    }
    if (iso <= cutoffIso) {
      worst = 'near-3m';
    }
  }
  return worst;
}

