import type { PermissionLevel } from './auth';

export type WardUnit = 'CCU' | 'SD' | 'General Ward' | 'All Units';

export type TaskFrequency = 'weekly' | 'monthly';

export type TaskStatus = 'pending' | 'completed' | 'follow-up';

export type InventoryCategoryId =
  | 'equipment'
  | 'store'
  | 'prep-room'
  | 'blood-trolley'
  | 'procedure-trolley'
  | 'iv-meds'
  | 'transfer-bag';

export interface CategoryMeta {
  id: InventoryCategoryId | string;
  label: string;
  shortLabel: string;
  description: string;
  supportsUnitSplit: boolean;
  isEquipment?: boolean;
}

export interface StoreRoomList {
  id: string;
  name: string;
  description?: string;
}

export interface ScheduleTask {
  id: string;
  title: string;
  category: string;
  unit: WardUnit;
  frequency: TaskFrequency;
  dueDate: string; // YYYY-MM-DD
  lastCompletedDate: string | null;
  lastInspector: string | null;
  status: TaskStatus;
  assignedRole: string;
  notes: string;
}

export type EquipmentStatus =
  | 'Operational'
  | 'Needs Calibration'
  | 'Under Maintenance'
  | 'Out of Service';

export type IvMedsGroupId = 'cad' | 'high-alert' | 'refrigerator' | 'iv-fluids' | 'near-expiry';

export interface InventoryItem {
  id: string;
  categoryId: string;
  storeRoomId?: string; // Store room list ID for Store Items (e.g., 'store-1', 'store-2')
  medGroup?: IvMedsGroupId;
  name: string;
  unit: 'CCU' | 'SD' | 'General Ward';
  locationDetail: string;
  quantity: number;
  parLevel: number;
  unitOfMeasure: string;
  batchOrSerial: string;
  otherCode?: string;
  expiryDate: string | null; // YYYY-MM-DD (used for consumables/meds/sterile packs)
  secondExpiryDate?: string | null; // YYYY-MM-DD (optional Expiry Date 2 for Store Items)
  expiryDisplay?: string; // Verbatim expiry text (e.g., "21/11/2026, 18/11/2026", "03/2030", "NIL", "CSSD")
  equipmentStatus?: EquipmentStatus;
  nextPmDate?: string | null; // YYYY-MM-DD (used for medical equipment PPM)
  extraColumns?: Record<string, string>; // Table-specific multi-column fields (e.g., monitor accessories, crash cart trolley accessories, suction/oxygenation)
  lastCheckedDate: string;
  lastCheckedBy: string;
  notes: string;
}

export type EquipmentMaintenanceLogStatus =
  | 'Open'
  | 'Reported to Biomed'
  | 'Sent to Workshop'
  | 'Awaiting Parts'
  | 'Repaired / Returned';

export interface EquipmentMaintenanceLogEntry {
  id: string;
  equipmentItemId?: string;
  equipmentName: string;
  tableName: string;
  mohNumber: string;
  unit: 'CCU' | 'SD' | 'General Ward';
  issueDescription: string;
  reportedDate: string;
  reportedBy: string;
  workOrderNo: string;
  serviceDepartment: string;
  actionTaken: string;
  status: EquipmentMaintenanceLogStatus;
  resolvedDate: string | null;
  verifiedBy: string;
  linkedTicketId?: string;
}

export type EnvironmentalSection =
  | 'Fire-Extinguishing & Life Safety'
  | 'Ward Environment & Cold Chain'
  | 'Clinical Utilities & Waste'
  | string;

export type RoundCheckResult = 'pass' | 'action-needed' | 'pending';
export type EnvironmentalResponse = 'yes' | 'no' | 'na';

export interface EnvironmentalCheckItem {
  id: string;
  section: EnvironmentalSection;
  domainHeading?: string;
  groupId?: string;
  groupTitle?: string;
  questionCode?: string;
  title: string;
  location: string;
  frequency: TaskFrequency;
  result: RoundCheckResult;
  response?: EnvironmentalResponse;
  measuredValue?: string;
  lastCheckedDate: string | null;
  inspector: string | null;
  notes: string;
  isCustom?: boolean;
}

export interface EnvironmentalFollowUpRow {
  id: string;
  issue: string;
  date: string;
  responsibleDept: string;
  workOrderSubmitted: boolean;
  dateCompleted: string;
  highlightRed?: boolean;
  linkedTicketId?: string;
}

export interface EnvironmentalRoundMeta {
  departmentInspected: string;
  inspectionDateMonth: string;
  managerHead: string;
  groupComments: Record<string, string>;
  followUpTableHeader: string;
  followUpRows: EnvironmentalFollowUpRow[];
  followUpFooterNote: string;
  staffAssignments: StoreStaffAssignment[];
}

export type TicketPriority = 'Urgent' | 'Routine';
export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';

export interface MaintenanceTicket {
  id: string;
  title: string;
  sourceArea: string;
  unit: WardUnit;
  department: 'Biomedical Engineering' | 'Facilities & HVAC' | 'Fire Safety' | 'Pharmacy & Supply';
  priority: TicketPriority;
  status: TicketStatus;
  reportedDate: string;
  reportedBy: string;
  targetDate: string;
  resolvedDate: string | null;
  notes: string;
  linkedFollowUpId?: string;
  linkedEquipmentLogId?: string;
}

export interface OxygenCylinder {
  id: string;
  cylinderCode: string; // Cylinder Batch Number (e.g., "5J54")
  location: string; // Cylinder Location (e.g., "208 CCU")
  unit: 'CCU' | 'SD' | 'General Ward';
  size: 'E-Cylinder (Portable)' | 'D-Cylinder' | 'H/J-Cylinder (Backup)';
  sizeLiters?: number; // Cylinder Size (ltr), e.g., 1000 or 500
  dateOfFilling?: string; // DD-MM-YY (e.g., "30-12-25")
  typeOfGas?: string; // e.g., "OXYGEN"
  cylinderType?: string; // e.g., "Aluminium"
  conditionStatus?: string; // e.g., "GOOD/ green"
  spareAvailable?: boolean; // Availability of Spare Cylinders (Yes/No)
  pressurePsi: number; // 0 - 2500 PSI (e.g., 2000)
  minThresholdPsi: number; // typically 500 PSI
  valveAndLeakCheck: boolean; // Regulator & Valve Functioning (Yes/No)
  securedInRack: boolean;
  hydrostaticExpiry: string; // YYYY-MM-DD
  lastCheckedDate: string;
  lastCheckedBy: string;
  notes: string; // Remarks/Issues Noted
}

export type CheckingWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sunday ... 6=Saturday

export interface CylinderWeekStaffMember {
  id: string;
  staffName: string;
  role: string;
  signature: string;
}

export interface CylinderWeekRowRecord {
  cylinderId: string;
  date?: string; // DD-MM-YY override
  pressurePsi?: number;
  conditionStatus?: string;
  valveFunctioning?: boolean;
  spareAvailable?: boolean;
  checkedBy?: string;
  remarks?: string;
}

export interface CylinderWeekPlan {
  weekNumber: number; // 1..5
  checkDate: string; // YYYY-MM-DD
  assignedStaff: CylinderWeekStaffMember[];
  records?: Record<string, CylinderWeekRowRecord>;
}

export interface CylinderMonthlySchedule {
  wardLocation: string; // e.g., "208 CCU"
  month: number; // 1..12
  year: number; // e.g., 2026
  checkDayOfWeek: CheckingWeekday;
  weeks: CylinderWeekPlan[]; // 4 or 5 weeks depending on month & checking day
}

export interface OxygenCheckLog {
  id: string;
  cylinderId: string;
  cylinderCode: string;
  checkedDate: string;
  inspector: string;
  pressurePsi: number;
  valvePass: boolean;
  securedPass: boolean;
  notes: string;
}

export interface CrashCartItemRow {
  id: string;
  sectionId:
    | 'top-shelf'
    | 'drawer-1'
    | 'drawer-2'
    | 'cad-cupboard'
    | 'fridge'
    | 'drawer-3'
    | 'drawer-4-p1'
    | 'drawer-4-p2'
    | 'treatment-room'
    | 'emergency-c'
    | 'side-cart';
  no: string;
  name: string;
  quantity: string;
  /**
   * Layout mode for the Expiry Date cell(s) matching the official Appendix 2 PDF grid:
   * - 'pair': 2 side-by-side cells (Page 1, Page 3 continuation/accessories)
   * - 'triple': 3 side-by-side cells (Page 2 single-row items)
   * - 'single': 1 full-width cell (items 14-18 in 3rd drawer)
   * - 'split-2x2': 2 rows x 2 columns (Ambo, ETT 3-5, CVC, Chest tubes)
   * - 'split-2x3': 2 rows x 3 columns (ETT 6-8, Laryngoscope, LMA, IV Cannula, Needles)
   */
  cellLayout: 'pair' | 'triple' | 'single' | 'split-2x2' | 'split-2x3';
  hasExpirySubRow?: boolean; // Renders "Expiry" label in col 2 on the second row
  slots: string[];
}

export interface CrashCartChecklist {
  id: string;
  defibLabel: string; // e.g., "A", "B", "C"
  cartTitle: string; // e.g., "Crash Cart A"
  checkDate: string; // DD / MM / YYYY or YYYY-MM-DD formatted
  nextDueDate: string;
  lockNumber: string;
  weeklyCheck: boolean;
  followingUse: boolean;
  lockNotIntact: boolean;
  items: CrashCartItemRow[];
  staffNurseComment: string;
  staffNurseName: string;
  supervisorComment: string;
  supervisorName: string;
  headNurseComment: string;
  headNurseName: string;
  staffCommentsContinued: string;
  pharmacistName: string;
  pharmacistSignature: string;
  pharmacistDate: string;
  biomedName: string;
  biomedSignature: string;
  biomedDate: string;
  qualityNurseName: string;
  qualityNurseSignature: string;
  qualityNurseDate: string;
}

export interface CadDrugRow {
  id: string;
  drugName: string;
  expiryDate: string;
  extraExpiryDates?: string[];
  shifts: string[]; // length 21 (7 days x M, E, N)
}

export interface CadChecklistForm {
  unit: string;
  month: string;
  dayDates: string[]; // length 7
  rows: CadDrugRow[]; // 21 rows
  currentShiftTl: string[]; // length 21
  previousShiftTl: string[]; // length 21
}

export type WeeklyStockFormId =
  | 'high-alert'
  | 'near-expiry'
  | 'refrigerator'
  | 'stock-meds'
  | 'iv-fluids-lotions';

export interface WeeklyStockRow {
  id: string;
  slNo: string;
  medicationName: string;
  wardQuantity: string;
  checks: { qty: string; expDate: string }[]; // length 5
}

export interface WeeklyStockChecklistForm {
  id: WeeklyStockFormId;
  title: string;
  formCode: string;
  location: string;
  month: string;
  weekDates: string[]; // length 5
  rows: WeeklyStockRow[]; // 12 rows
  staffSignatures: string[]; // length 5
}

export interface MonthlyStoreRow {
  id: string;
  isCategoryHeader?: boolean;
  stockNo: string;
  description: string;
  qtyAvailable: string;
  expiryDate1: string;
  expiryDate2: string;
}

export interface MonthlyStoreChecklistForm {
  formCode: string;
  ward: string;
  monthYear: string;
  rows: MonthlyStoreRow[]; // 17 rows
  staffName: string;
  signature: string;
  date: string;
  staffAssignments?: StoreStaffAssignment[];
}

export interface PharmacyRequestItemRow {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  reqQty: string;
  suppliedQty: string;
  lotNo: string;
  expiryDate: string;
}

export interface PharmacyRequestForm {
  requestDate: string;
  requesterLocation: string;
  requesterCostCenter: string;
  contactNo: string;
  requesterName: string;
  requesterCpr: string;
  requesterSignature: string;
  remarks: string;
  rows: PharmacyRequestItemRow[];
  preparedFromLocation: string;
  preparerCostCenter: string;
  preparationDate: string;
  preparedBy: string;
  preparerCpr: string;
  preparerSign: string;
  receivingDate: string;
  receiverLocation: string;
  receivedBy: string;
  receiverCpr: string;
  receiverSign: string;
}

export type RequestCatalogSource = 'iv-lotion' | 'pharmacy-stock';

export interface PharmacyCatalogItem {
  id: string;
  catalog: RequestCatalogSource;
  description: string;
  itemCode: string;
  defaultUom: string;
  isCustom?: boolean;
}

export interface PharmacyFormsState {
  autoSyncNearExpiry?: boolean;
  cad: CadChecklistForm;
  weeklyForms: Record<WeeklyStockFormId, WeeklyStockChecklistForm>;
  monthlyStore: MonthlyStoreChecklistForm;
  requestForm: PharmacyRequestForm;
  customRequestCatalogItems?: PharmacyCatalogItem[];
}

export interface TransferBagChecklistMeta {
  wardNumber?: string;
  month: string;
  year: string;
  checkedBy: string;
  date: string;
}

export interface IvMedsStaffAssignment {
  id: string;
  staffName: string;
  role: string;
  assignedLists: string;
  checkedDate: string;
  signature: string;
}

export interface StoreStaffAssignment {
  id: string;
  staffName: string;
  role: string;
  assignedSections: string;
  checkedDate: string;
  signature: string;
}

export interface SectionPeriodMeta {
  wardNumber: string;
  month: string;
  year: string;
  staffName?: string;
  signature?: string;
  date?: string;
  comments?: string;
  staffAssignments?: StoreStaffAssignment[];
}

export interface IvMedsAuditMeta {
  wardNumber?: string;
  month?: string;
  year?: string;
  monthYear: string;
  staffAssignments: IvMedsStaffAssignment[];
  notes: string;
}

export interface WardStaffMember {
  id: string;
  name: string;
  email?: string;
  password?: string;
  roleTitle: string;
  status: 'active' | 'inactive';
  taskPermissions: Record<string, PermissionLevel>;
  inventoryPermissions: Record<string, PermissionLevel>;
}

export interface MonthlyInventoryCategorySummary {
  categoryId: string;
  categoryLabel: string;
  total: number;
  expired: number;
  expiringSoon: number;
  lowStock: number;
}

export interface MonthlyRecordSnapshot {
  monthKey: string; // YYYY-MM (e.g., "2026-12")
  label: string; // e.g., "December 2026"
  savedAt: string; // ISO timestamp
  savedBy: string;
  autoSaved?: boolean;
  summary: {
    tasksCompleted: number;
    tasksFollowUp: number;
    tasksTotal: number;
    inventoryTotal: number;
    expiredCount: number;
    expiringSoonCount: number;
    lowStockCount: number;
    crashCartsChecked: number;
    crashCartsTotal: number;
    environmentalPass: number;
    environmentalActionNeeded: number;
    environmentalTotal: number;
    oxygenCheckedCount: number;
    oxygenCriticalCount: number;
    oxygenTotal: number;
    maintenanceOpen: number;
    maintenanceResolved: number;
  };
  details: {
    inventoryByCategory: MonthlyInventoryCategorySummary[];
    tasks: Array<{
      id: string;
      title: string;
      category: string;
      unit: WardUnit;
      frequency: TaskFrequency;
      status: TaskStatus;
      lastCompletedDate: string | null;
      lastInspector: string | null;
      dueDate: string;
    }>;
    inventoryAlerts: Array<{
      id: string;
      name: string;
      categoryId: string;
      categoryLabel: string;
      unit: 'CCU' | 'SD' | 'General Ward';
      quantity: number;
      parLevel: number;
      expiryDate: string | null;
      issue: 'Expired' | 'Expiring Soon' | 'Low Stock';
      lastCheckedBy: string;
    }>;
    crashCarts: Array<{
      id: string;
      cartTitle: string;
      checkDate: string;
      lockNumber: string;
      weeklyCheck: boolean;
      staffNurseName: string;
    }>;
    environmentalIssues: Array<{
      id: string;
      section: string;
      title: string;
      location: string;
      result: RoundCheckResult;
      inspector: string | null;
      notes: string;
    }>;
    oxygenLogs: Array<{
      id: string;
      cylinderCode: string;
      checkedDate: string;
      inspector: string;
      pressurePsi: number;
      valvePass: boolean;
      securedPass: boolean;
    }>;
    maintenanceTickets: Array<{
      id: string;
      title: string;
      department: string;
      priority: TicketPriority;
      status: TicketStatus;
      reportedDate: string;
      resolvedDate: string | null;
      reportedBy: string;
    }>;
  };
}

export type HistoryModuleTag =
  | 'Ward Tasks'
  | 'Inventory & Expiry'
  | 'Crash Cart'
  | 'Pharmacy Forms'
  | 'Environmental & Fire'
  | 'Oxygen Cylinders'
  | 'Maintenance'
  | 'Record Archive';

export interface RecordHistoryLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  timestamp: string; // ISO string
  module: HistoryModuleTag;
  action: string;
  summary: string;
  actor: string;
}

export interface HistoryRetentionMeta {
  retentionMonths: number; // Always 6 months rolling
  lastPrunedAt: string | null;
  lastDeletedMonths: string[];
  lastDeletedEntriesCount: number;
}

/**
 * Full-year monthly staff assignment plan:
 * - Each moduleKey is a Ward Operations key (e.g. 'schedule', 'crash-cart', 'oxygen', ...)
 *   or an Inventory & Expiry key prefixed with 'inv:' (e.g. 'inv:equipment', 'inv:store', ...).
 * - Each month (1..12) holds 1–4 assigned staff member IDs per moduleKey.
 * - During a given month, only the assigned staff (plus Admin) can edit/perform that task;
 *   all other staff have View-Only access.
 */
export type MonthlyStaffAssignments = Record<string, string[]>;
export type YearlyStaffPlan = Record<number, MonthlyStaffAssignments>;
export type AnnualPlanByYear = Record<number, YearlyStaffPlan>;

export interface PasswordResetRequest {
  id: string;
  staffId: string;
  staffName: string;
  accountEmail: string;
  requestedAt: string; // ISO timestamp
  note?: string;
  status: 'pending' | 'resolved';
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface WardAccessControlState {
  adminUsername: string;
  adminPassword: string;
  adminDisplayName: string;
  activeProfileId: string; // 'admin' or WardStaffMember.id
  staffMembers: WardStaffMember[];
  annualPlan?: AnnualPlanByYear;
  passwordResetRequests?: PasswordResetRequest[];
}

export interface WardStoreData {
  wardName: string;
  defaultInspector: string;
  customCategories: CategoryMeta[];
  storeRooms?: StoreRoomList[];
  accessControl?: WardAccessControlState;
  monthlyHistory?: MonthlyRecordSnapshot[];
  activityHistory?: RecordHistoryLogEntry[];
  historyRetentionMeta?: HistoryRetentionMeta;
  tasks: ScheduleTask[];
  inventory: InventoryItem[];
  environmentalChecks: EnvironmentalCheckItem[];
  maintenanceTickets: MaintenanceTicket[];
  oxygenCylinders: OxygenCylinder[];
  oxygenLogs: OxygenCheckLog[];
  cylinderSchedule?: CylinderMonthlySchedule;
  crashCarts: CrashCartChecklist[];
  pharmacyForms: PharmacyFormsState;
  transferBagMeta?: TransferBagChecklistMeta;
  ivMedsAuditMeta?: IvMedsAuditMeta;
  sectionMeta?: Record<string, SectionPeriodMeta>;
  environmentalRoundMeta?: EnvironmentalRoundMeta;
  equipmentMaintenanceLogs?: EquipmentMaintenanceLogEntry[];
  lastBackupDate: string | null;
}
