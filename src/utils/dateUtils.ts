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

/**
 * Returns the ISO date (YYYY-MM-DD) of the next Sunday strictly after dateIso.
 * If dateIso is already a Sunday, returns the following Sunday (+7 days).
 */
export function getNextSundayIso(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const daysUntilNextSunday = 7 - dt.getUTCDay();
  return addDaysIso(dateIso, daysUntilNextSunday);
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

function clampDayParts(year: number, month: number, day: number): { y: number; m: number; d: number } {
  const safeM = Math.max(1, Math.min(12, Math.trunc(month)));
  const maxDay = new Date(Date.UTC(year, safeM, 0)).getUTCDate();
  const safeD = Math.max(1, Math.min(maxDay, Math.trunc(day)));
  return { y: year, m: safeM, d: safeD };
}

function formatDmy(y: number, m: number, d: number): string {
  const clamped = clampDayParts(y, m, d);
  return `${String(clamped.d).padStart(2, '0')}/${String(clamped.m).padStart(2, '0')}/${clamped.y}`;
}

function formatMy(y: number, m: number): string {
  const safeM = Math.max(1, Math.min(12, Math.trunc(m)));
  return `${String(safeM).padStart(2, '0')}/${y}`;
}

/**
 * Formats a year & month (or YYYY-MM / "November 2026" / "11-26" / "112026" string) strictly as mm/yyyy.
 */
export function formatMonthYear(yearOrRaw: number | string, month?: number): string {
  if (typeof yearOrRaw === 'number' && typeof month === 'number') {
    return formatMy(yearOrRaw, month);
  }
  const raw = String(yearOrRaw || '').trim();
  if (!raw) return '';

  // ISO YYYY-MM or YYYY-MM-DD (also with / or .)
  const isoYm = raw.match(/^(\d{4})[\/.\-\s](\d{1,2})(?:[\/.\-\s]\d{1,2})?$/);
  if (isoYm) {
    const y = Number(isoYm[1]);
    const m = Number(isoYm[2]);
    if (m >= 1 && m <= 12 && y >= 1900 && y <= 2099) {
      return formatMy(y, m);
    }
  }

  // Full dd/mm/yyyy -> extract mm/yyyy (auto-swapping mm/dd/yyyy if middle > 12)
  const fullDmy = raw.match(/^(\d{1,2})\s*[\/.\-\s]\s*(\d{1,2})\s*[\/.\-\s]\s*(\d{2,4})$/);
  if (fullDmy) {
    let p1 = Number(fullDmy[1]);
    let p2 = Number(fullDmy[2]);
    const y = expandYear(Number(fullDmy[3]));
    if (p1 >= 1 && p1 <= 12 && p2 >= 13 && p2 <= 31) {
      const tmp = p1;
      p1 = p2;
      p2 = tmp;
    }
    if (p2 >= 1 && p2 <= 12 && y >= 1900 && y <= 2099) {
      return formatMy(y, p2);
    }
  }

  // Month-Year m/yyyy, m-yy, m.yyyy, m yyyy
  const slashMy = raw.match(/^(\d{1,2})\s*[\/.\-\s]\s*(\d{2,4})$/);
  if (slashMy) {
    const m = Number(slashMy[1]);
    const y = expandYear(Number(slashMy[2]));
    if (m >= 1 && m <= 12 && y >= 1900 && y <= 2099) {
      return formatMy(y, m);
    }
  }

  // Pure digits: MMYYYY (6 digits), MYYYY (5 digits), MMYY (4 digits)
  const digits = raw.match(/^(\d{4,6})$/);
  if (digits) {
    const d = digits[1];
    if (d.length === 6) {
      const m = Number(d.slice(0, 2));
      const y = Number(d.slice(2));
      if (m >= 1 && m <= 12 && y >= 2000 && y <= 2099) return formatMy(y, m);
      const y2 = Number(d.slice(0, 4));
      const m2 = Number(d.slice(4));
      if (m2 >= 1 && m2 <= 12 && y2 >= 2000 && y2 <= 2099) return formatMy(y2, m2);
    } else if (d.length === 5) {
      const m = Number(d.slice(0, 1));
      const y = Number(d.slice(1));
      if (m >= 1 && m <= 9 && y >= 2000 && y <= 2099) return formatMy(y, m);
    } else if (d.length === 4) {
      const m = Number(d.slice(0, 2));
      const rawY = Number(d.slice(2));
      if (m >= 1 && m <= 12 && rawY >= 20 && rawY <= 99) return formatMy(expandYear(rawY), m);
    }
  }

  // Named month + year (e.g., "November 2026", "Nov-26", "Nov/2026", "Nov 26")
  const nameYear = raw.match(/^([A-Za-z]+)\.?\s*[\/.\-\s]\s*(\d{2,4})$/);
  if (nameYear) {
    const m = MONTH_NAME_TO_NUMBER[nameYear[1].toLowerCase()];
    const y = expandYear(Number(nameYear[2]));
    if (m && y >= 1900 && y <= 2099) {
      return formatMy(y, m);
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

  // 0a. Named full date: "28 Dec 2026", "28-Dec-26", "28 December, 2026" -> dd/mm/yyyy
  text = text.replace(
    /\b(\d{1,2})\s*[\/.\-\s]\s*(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?,?\s*[\/.\-\s]?\s*(\d{2,4})\b/gi,
    (match, dStr, monStr, yStr) => {
      const d = Number(dStr);
      const m = MONTH_NAME_TO_NUMBER[monStr.toLowerCase()];
      const rawY = Number(yStr);
      const validY =
        (yStr.length === 4 && rawY >= 1900 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      if (m && d >= 1 && d <= 31 && validY) {
        return formatDmy(expandYear(rawY), m, d);
      }
      return match;
    }
  );

  // 0b. Named US full date: "Dec 28, 2026", "November 5 2026" -> dd/mm/yyyy
  text = text.replace(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(\d{2,4})\b/gi,
    (match, monStr, dStr, yStr) => {
      const d = Number(dStr);
      const m = MONTH_NAME_TO_NUMBER[monStr.toLowerCase()];
      const rawY = Number(yStr);
      const validY =
        (yStr.length === 4 && rawY >= 1900 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      if (m && d >= 1 && d <= 31 && validY) {
        return formatDmy(expandYear(rawY), m, d);
      }
      return match;
    }
  );

  // 0c. Named Month + Year: "November 2026", "Nov-26", "Nov/2026" -> mm/yyyy
  text = text.replace(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s*[\/.\-\s]\s*(\d{2,4})\b/gi,
    (match, monStr, yStr) => {
      const m = MONTH_NAME_TO_NUMBER[monStr.toLowerCase()];
      const rawY = Number(yStr);
      const validY =
        (yStr.length === 4 && rawY >= 1900 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      return m && validY ? formatMy(expandYear(rawY), m) : match;
    }
  );

  // 1. ISO YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD -> dd/mm/yyyy
  text = text.replace(/\b(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})\b/g, (match, yStr, moStr, dStr) => {
    const y = Number(yStr);
    const m = Number(moStr);
    const d = Number(dStr);
    if (y >= 1900 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return formatDmy(y, m, d);
    }
    return match;
  });

  // 2. Full d/m/yy, d-m-yy, d.m.yy, d/m/yyyy, d-m-yyyy, d / m / yyyy -> dd/mm/yyyy
  //    Also auto-swaps US mm/dd/yyyy when p1 is 1..12 and p2 is 13..31!
  text = text.replace(
    /(?<![\d/.-])(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{2,4})(?![\d/.-])/g,
    (match, p1Str, p2Str, yStr) => {
      let d = Number(p1Str);
      let m = Number(p2Str);
      const rawY = Number(yStr);
      const validYear =
        (yStr.length === 4 && rawY >= 1900 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      if (!validYear) return match;
      if (d >= 1 && d <= 12 && m >= 13 && m <= 31) {
        const tmp = d;
        d = m;
        m = tmp;
      }
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
        return formatDmy(expandYear(rawY), m, d);
      }
      return match;
    }
  );

  // 3. ISO YYYY-MM -> mm/yyyy
  text = text.replace(/(?<![\d/.-])(\d{4})[\/.\-](\d{1,2})(?![\d/.-])/g, (match, yStr, mStr) => {
    const y = Number(yStr);
    const m = Number(mStr);
    if (y >= 2000 && y <= 2099 && m >= 1 && m <= 12) {
      return formatMy(y, m);
    }
    return match;
  });

  // 4. Month-Year m/yyyy, m-yyyy, m.yyyy, m/yy, m-yy, m.yy -> mm/yyyy
  text = text.replace(
    /(?<![\d/.-])(\d{1,2})\s*[\/.\-]\s*(\d{2,4})(?![\d/.-])/g,
    (match, mStr, yStr) => {
      const m = Number(mStr);
      const rawY = Number(yStr);
      const validYear =
        (yStr.length === 4 && rawY >= 2000 && rawY <= 2099) ||
        (yStr.length === 2 && rawY >= 20 && rawY <= 50);
      if (m >= 1 && m <= 12 && validYear) {
        return formatMy(expandYear(rawY), m);
      }
      return match;
    }
  );

  // Ensure clean spacing after commas between multiple normalized dates (e.g., "09/2029,04/2030")
  text = text.replace(/(\d{4}),(\d{2}\/)/g, '$1, $2');

  return text;
}

export type DateAutoCorrectMode =
  | 'date'
  | 'date-or-month'
  | 'month-year'
  | 'month-only'
  | 'year-only'
  | 'multi-text';

/**
 * Smartly auto-corrects any user-entered date string into strict dd/mm/yyyy or mm/yyyy
 * (handling dashes, dots, spaces, swapped US mm/dd, digits-only like 28122026 or 032027,
 * named dates like "28 Dec 2026" or "Nov 2026", 2-digit years, and invalid day overflow).
 */
export function autoCorrectDateInput(
  raw: string | null | undefined,
  mode: DateAutoCorrectMode = 'date-or-month'
): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';

  const upper = trimmed.toUpperCase();
  if (
    upper === 'NIL' ||
    upper === 'NILL' ||
    upper === 'NA' ||
    upper === 'N/A' ||
    upper === 'PENDING' ||
    upper === 'CSSD' ||
    upper === 'ONCE USED' ||
    upper === 'NO EXPIRY'
  ) {
    return trimmed;
  }

  if (mode === 'month-only') {
    if (/^\d{1,2}$/.test(trimmed)) {
      const m = Number(trimmed);
      if (m >= 1 && m <= 12) return String(m).padStart(2, '0');
    }
    const named = MONTH_NAME_TO_NUMBER[trimmed.replace(/\.$/, '').toLowerCase()];
    if (named) return String(named).padStart(2, '0');
    const asMy = formatMonthYear(trimmed);
    if (/^\d{2}\/\d{4}$/.test(asMy)) return asMy.split('/')[0];
    return trimmed;
  }

  if (mode === 'year-only') {
    if (/^\d{2}$/.test(trimmed)) {
      return String(expandYear(Number(trimmed)));
    }
    if (/^\d{4}$/.test(trimmed)) return trimmed;
    const asMy = formatMonthYear(trimmed);
    if (/^\d{2}\/\d{4}$/.test(asMy)) return asMy.split('/')[1];
    return trimmed;
  }

  if (mode === 'month-year') {
    return formatMonthYear(trimmed);
  }

  if (mode === 'multi-text') {
    // If the whole string is a pure-digit date (e.g., 28122026, 281226, 032027), auto-correct it
    if (/^\d{4,8}$/.test(trimmed)) {
      return autoCorrectDateInput(trimmed, 'date-or-month');
    }
    return normalizeDatesInText(trimmed);
  }

  // mode === 'date' or 'date-or-month'
  // 1. Pure digits (no separators): 8 digits (ddmmyyyy / yyyymmdd), 6 digits (mmyyyy / ddmmyy), 5 digits (myyyy), 4 digits (mmyy)
  if (/^\d{4,8}$/.test(trimmed)) {
    if (trimmed.length === 8) {
      // Check YYYYMMDD first if starts with 19/20
      const yFirst = Number(trimmed.slice(0, 4));
      const mFirst = Number(trimmed.slice(4, 6));
      const dFirst = Number(trimmed.slice(6, 8));
      if (yFirst >= 1900 && yFirst <= 2099 && mFirst >= 1 && mFirst <= 12 && dFirst >= 1 && dFirst <= 31) {
        return formatDmy(yFirst, mFirst, dFirst);
      }
      // Otherwise DDMMYYYY (with US MMDDYYYY swap if second pair is 13..31)
      let p1 = Number(trimmed.slice(0, 2));
      let p2 = Number(trimmed.slice(2, 4));
      const y = Number(trimmed.slice(4, 8));
      if (p1 >= 1 && p1 <= 12 && p2 >= 13 && p2 <= 31) {
        const tmp = p1;
        p1 = p2;
        p2 = tmp;
      }
      if (y >= 1900 && y <= 2099 && p2 >= 1 && p2 <= 12 && p1 >= 1 && p1 <= 31) {
        return formatDmy(y, p2, p1);
      }
    } else if (trimmed.length === 6) {
      // Check MMYYYY first (e.g. 032027)
      const m6 = Number(trimmed.slice(0, 2));
      const y6 = Number(trimmed.slice(2, 6));
      if (m6 >= 1 && m6 <= 12 && y6 >= 2000 && y6 <= 2099) {
        if (mode === 'date-or-month') return formatMy(y6, m6);
        const lastDay = new Date(Date.UTC(y6, m6, 0)).getUTCDate();
        return formatDmy(y6, m6, lastDay);
      }
      // Otherwise DDMMYY (e.g. 281226) with US MMDDYY swap if middle > 12
      let p1 = Number(trimmed.slice(0, 2));
      let p2 = Number(trimmed.slice(2, 4));
      const y = expandYear(Number(trimmed.slice(4, 6)));
      if (p1 >= 1 && p1 <= 12 && p2 >= 13 && p2 <= 31) {
        const tmp = p1;
        p1 = p2;
        p2 = tmp;
      }
      if (p2 >= 1 && p2 <= 12 && p1 >= 1 && p1 <= 31) {
        return formatDmy(y, p2, p1);
      }
    } else if (trimmed.length === 5 && mode === 'date-or-month') {
      const m5 = Number(trimmed.slice(0, 1));
      const y5 = Number(trimmed.slice(1, 5));
      if (m5 >= 1 && m5 <= 9 && y5 >= 2000 && y5 <= 2099) {
        return formatMy(y5, m5);
      }
    } else if (trimmed.length === 4 && mode === 'date-or-month') {
      const m4 = Number(trimmed.slice(0, 2));
      const rawY = Number(trimmed.slice(2, 4));
      if (m4 >= 1 && m4 <= 12 && rawY >= 20 && rawY <= 99) {
        return formatMy(expandYear(rawY), m4);
      }
    }
  }

  // 2. Space-separated 3-part date (e.g., "28 12 2026" or "5 3 26")
  const spaceDmy = trimmed.match(/^(\d{1,2})\s+(\d{1,2})\s+(\d{2,4})$/);
  if (spaceDmy) {
    let d = Number(spaceDmy[1]);
    let m = Number(spaceDmy[2]);
    const y = expandYear(Number(spaceDmy[3]));
    if (d >= 1 && d <= 12 && m >= 13 && m <= 31) {
      const tmp = d;
      d = m;
      m = tmp;
    }
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1900 && y <= 2099) {
      return formatDmy(y, m, d);
    }
  }

  // 3. Space-separated 2-part month-year (e.g., "3 2027" or "11 26")
  const spaceMy = trimmed.match(/^(\d{1,2})\s+(\d{2,4})$/);
  if (spaceMy) {
    const m = Number(spaceMy[1]);
    const rawY = Number(spaceMy[2]);
    const validY =
      (spaceMy[2].length === 4 && rawY >= 2000 && rawY <= 2099) ||
      (spaceMy[2].length === 2 && rawY >= 20 && rawY <= 99);
    if (m >= 1 && m <= 12 && validY) {
      const y = expandYear(rawY);
      if (mode === 'date-or-month') return formatMy(y, m);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return formatDmy(y, m, lastDay);
    }
  }

  const normalized = normalizeDatesInText(trimmed);

  // If strict 'date' mode and result is mm/yyyy, expand to end-of-month dd/mm/yyyy
  if (mode === 'date') {
    const myOnly = normalized.match(/^(\d{2})\/(\d{4})$/);
    if (myOnly) {
      const m = Number(myOnly[1]);
      const y = Number(myOnly[2]);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return formatDmy(y, m, lastDay);
    }
  }

  return normalized;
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

  return autoCorrectDateInput(trimmed, 'date-or-month');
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
 * Parses any user-entered date (dd/mm/yyyy, d.m.yy, 28122026, 12/28/2026, 28 Dec 2026,
 * or mm/yyyy / Nov 2026 / 032027 when allowMonthYear is true) into canonical YYYY-MM-DD.
 * Returns null if invalid.
 */
export function parseDisplayDateToIso(
  input: string,
  allowMonthYear = false
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const corrected = autoCorrectDateInput(trimmed, allowMonthYear ? 'date-or-month' : 'date');

  const dmyMatch = corrected.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
      return clampDayToMonth(y, m, d);
    }
    return null;
  }

  if (allowMonthYear) {
    const myMatch = corrected.match(/^(\d{2})\/(\d{4})$/);
    if (myMatch) {
      const m = Number(myMatch[1]);
      const y = Number(myMatch[2]);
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
  const corrected = autoCorrectDateInput(checkDateStr, 'date');
  const m = corrected.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{2,4})/);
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
  const raw = slotValue.trim();
  if (!raw) return [];
  const upper = raw.toUpperCase();
  if (upper === 'NA' || upper === 'NIL' || upper === 'NILL') return [];

  const text = autoCorrectDateInput(raw, 'multi-text');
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

