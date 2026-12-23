export type ModuleColorKey =
  | 'teal'
  | 'rose'
  | 'indigo'
  | 'orange'
  | 'sky'
  | 'amber'
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'red'
  | 'fuchsia'
  | 'cyan';

export interface ModuleThemeTokens {
  key: ModuleColorKey;
  /** Inactive sidebar icon tile */
  iconSoft: string;
  /** Active sidebar icon tile */
  iconSolid: string;
  /** Active sidebar nav row */
  navActive: string;
  /** Hover sidebar nav row */
  navHover: string;
  /** Subtle top header banner surface */
  headerTint: string;
  /** Header icon badge */
  headerIcon: string;
  /** Primary accent CTA button */
  primaryBtn: string;
  /** Soft workspace page tint */
  canvasGradient: string;
  /** Section accent text */
  accentText: string;
}

export const MODULE_THEMES: Record<ModuleColorKey, ModuleThemeTokens> = {
  teal: {
    key: 'teal',
    iconSoft: 'bg-teal-100 text-teal-700',
    iconSolid: 'bg-teal-600 text-white shadow-sm',
    navActive: 'bg-teal-50 text-teal-900 font-semibold ring-1 ring-teal-200/80',
    navHover: 'hover:bg-teal-50/60 hover:text-teal-900',
    headerTint: 'bg-gradient-to-r from-teal-50/90 via-white to-cyan-50/70 border-teal-200/80',
    headerIcon: 'bg-teal-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-teal-50/55 via-slate-50 to-cyan-50/55',
    accentText: 'text-teal-700',
  },
  rose: {
    key: 'rose',
    iconSoft: 'bg-rose-100 text-rose-700',
    iconSolid: 'bg-rose-600 text-white shadow-sm',
    navActive: 'bg-rose-50 text-rose-900 font-semibold ring-1 ring-rose-200/80',
    navHover: 'hover:bg-rose-50/60 hover:text-rose-900',
    headerTint: 'bg-gradient-to-r from-rose-50/90 via-white to-pink-50/70 border-rose-200/80',
    headerIcon: 'bg-rose-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-rose-50/55 via-slate-50 to-pink-50/50',
    accentText: 'text-rose-700',
  },
  indigo: {
    key: 'indigo',
    iconSoft: 'bg-indigo-100 text-indigo-700',
    iconSolid: 'bg-indigo-600 text-white shadow-sm',
    navActive: 'bg-indigo-50 text-indigo-900 font-semibold ring-1 ring-indigo-200/80',
    navHover: 'hover:bg-indigo-50/60 hover:text-indigo-900',
    headerTint: 'bg-gradient-to-r from-indigo-50/90 via-white to-violet-50/70 border-indigo-200/80',
    headerIcon: 'bg-indigo-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-indigo-50/55 via-slate-50 to-violet-50/50',
    accentText: 'text-indigo-700',
  },
  orange: {
    key: 'orange',
    iconSoft: 'bg-orange-100 text-orange-700',
    iconSolid: 'bg-orange-500 text-white shadow-sm',
    navActive: 'bg-orange-50 text-orange-950 font-semibold ring-1 ring-orange-200/80',
    navHover: 'hover:bg-orange-50/60 hover:text-orange-950',
    headerTint: 'bg-gradient-to-r from-orange-50/90 via-white to-amber-50/70 border-orange-200/80',
    headerIcon: 'bg-orange-500 text-white',
    primaryBtn: 'bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-orange-50/55 via-slate-50 to-amber-50/50',
    accentText: 'text-orange-700',
  },
  sky: {
    key: 'sky',
    iconSoft: 'bg-sky-100 text-sky-700',
    iconSolid: 'bg-sky-600 text-white shadow-sm',
    navActive: 'bg-sky-50 text-sky-900 font-semibold ring-1 ring-sky-200/80',
    navHover: 'hover:bg-sky-50/60 hover:text-sky-900',
    headerTint: 'bg-gradient-to-r from-sky-50/90 via-white to-cyan-50/70 border-sky-200/80',
    headerIcon: 'bg-sky-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-sky-50/60 via-slate-50 to-cyan-50/55',
    accentText: 'text-sky-700',
  },
  amber: {
    key: 'amber',
    iconSoft: 'bg-amber-100 text-amber-700',
    iconSolid: 'bg-amber-500 text-white shadow-sm',
    navActive: 'bg-amber-50 text-amber-950 font-semibold ring-1 ring-amber-200/80',
    navHover: 'hover:bg-amber-50/60 hover:text-amber-950',
    headerTint: 'bg-gradient-to-r from-amber-50/90 via-white to-yellow-50/70 border-amber-200/80',
    headerIcon: 'bg-amber-500 text-white',
    primaryBtn: 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-amber-50/55 via-slate-50 to-yellow-50/50',
    accentText: 'text-amber-700',
  },
  blue: {
    key: 'blue',
    iconSoft: 'bg-blue-100 text-blue-700',
    iconSolid: 'bg-blue-600 text-white shadow-sm',
    navActive: 'bg-blue-50 text-blue-900 font-semibold ring-1 ring-blue-200/80',
    navHover: 'hover:bg-blue-50/60 hover:text-blue-900',
    headerTint: 'bg-gradient-to-r from-blue-50/90 via-white to-sky-50/70 border-blue-200/80',
    headerIcon: 'bg-blue-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-blue-50/55 via-slate-50 to-sky-50/50',
    accentText: 'text-blue-700',
  },
  emerald: {
    key: 'emerald',
    iconSoft: 'bg-emerald-100 text-emerald-700',
    iconSolid: 'bg-emerald-600 text-white shadow-sm',
    navActive: 'bg-emerald-50 text-emerald-900 font-semibold ring-1 ring-emerald-200/80',
    navHover: 'hover:bg-emerald-50/60 hover:text-emerald-900',
    headerTint: 'bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/70 border-emerald-200/80',
    headerIcon: 'bg-emerald-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-emerald-50/55 via-slate-50 to-teal-50/50',
    accentText: 'text-emerald-700',
  },
  violet: {
    key: 'violet',
    iconSoft: 'bg-violet-100 text-violet-700',
    iconSolid: 'bg-violet-600 text-white shadow-sm',
    navActive: 'bg-violet-50 text-violet-900 font-semibold ring-1 ring-violet-200/80',
    navHover: 'hover:bg-violet-50/60 hover:text-violet-900',
    headerTint: 'bg-gradient-to-r from-violet-50/90 via-white to-fuchsia-50/70 border-violet-200/80',
    headerIcon: 'bg-violet-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-violet-50/55 via-slate-50 to-fuchsia-50/50',
    accentText: 'text-violet-700',
  },
  red: {
    key: 'red',
    iconSoft: 'bg-red-100 text-red-700',
    iconSolid: 'bg-red-600 text-white shadow-sm',
    navActive: 'bg-red-50 text-red-900 font-semibold ring-1 ring-red-200/80',
    navHover: 'hover:bg-red-50/60 hover:text-red-900',
    headerTint: 'bg-gradient-to-r from-red-50/90 via-white to-rose-50/70 border-red-200/80',
    headerIcon: 'bg-red-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-red-50/55 via-slate-50 to-rose-50/50',
    accentText: 'text-red-700',
  },
  fuchsia: {
    key: 'fuchsia',
    iconSoft: 'bg-fuchsia-100 text-fuchsia-700',
    iconSolid: 'bg-fuchsia-600 text-white shadow-sm',
    navActive: 'bg-fuchsia-50 text-fuchsia-900 font-semibold ring-1 ring-fuchsia-200/80',
    navHover: 'hover:bg-fuchsia-50/60 hover:text-fuchsia-900',
    headerTint: 'bg-gradient-to-r from-fuchsia-50/90 via-white to-pink-50/70 border-fuchsia-200/80',
    headerIcon: 'bg-fuchsia-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-700 hover:to-pink-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-fuchsia-50/55 via-slate-50 to-pink-50/50',
    accentText: 'text-fuchsia-700',
  },
  cyan: {
    key: 'cyan',
    iconSoft: 'bg-cyan-100 text-cyan-700',
    iconSolid: 'bg-cyan-600 text-white shadow-sm',
    navActive: 'bg-cyan-50 text-cyan-900 font-semibold ring-1 ring-cyan-200/80',
    navHover: 'hover:bg-cyan-50/60 hover:text-cyan-900',
    headerTint: 'bg-gradient-to-r from-cyan-50/90 via-white to-sky-50/70 border-cyan-200/80',
    headerIcon: 'bg-cyan-600 text-white',
    primaryBtn: 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white shadow-sm',
    canvasGradient: 'bg-gradient-to-br from-cyan-50/55 via-slate-50 to-sky-50/50',
    accentText: 'text-cyan-700',
  },
};

const CUSTOM_FALLBACK_KEYS: ModuleColorKey[] = [
  'indigo',
  'emerald',
  'fuchsia',
  'sky',
  'amber',
  'teal',
];

export function getCategoryColorKey(categoryId: string): ModuleColorKey {
  switch (categoryId) {
    case 'equipment':
      return 'blue';
    case 'store':
      return 'emerald';
    case 'prep-room':
      return 'violet';
    case 'blood-trolley':
      return 'red';
    case 'procedure-trolley':
      return 'fuchsia';
    case 'iv-meds':
      return 'cyan';
    case 'transfer-bag':
      return 'orange';
    default: {
      let hash = 0;
      for (let i = 0; i < categoryId.length; i += 1) {
        hash = (hash * 31 + categoryId.charCodeAt(i)) >>> 0;
      }
      return CUSTOM_FALLBACK_KEYS[hash % CUSTOM_FALLBACK_KEYS.length];
    }
  }
}

export function getNavTheme(nav: string): ModuleThemeTokens {
  if (nav === 'my-tasks') return MODULE_THEMES.emerald;
  if (nav === 'schedule') return MODULE_THEMES.teal;
  if (nav === 'crash-cart') return MODULE_THEMES.rose;
  if (nav === 'pharmacy-forms') return MODULE_THEMES.indigo;
  if (nav === 'environmental') return MODULE_THEMES.orange;
  if (nav === 'oxygen') return MODULE_THEMES.sky;
  if (nav === 'maintenance') return MODULE_THEMES.amber;
  if (nav === 'history') return MODULE_THEMES.emerald;
  if (nav === 'admin-staff') return MODULE_THEMES.violet;
  if (nav.startsWith('inv:')) {
    return MODULE_THEMES[getCategoryColorKey(nav.slice(4))];
  }
  return MODULE_THEMES.teal;
}
