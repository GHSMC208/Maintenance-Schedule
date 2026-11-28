import { Check, CheckSquare, ListChecks, Search, Square, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_STORE_ROOM_ID,
  RAW_STORE_CHECKLIST_ITEMS,
  STORE_SECTIONS,
} from '../data/storeItemsSeed';
import type { InventoryItem, StoreRoomList } from '../types/ward';
import { getTodayIso } from '../utils/dateUtils';

interface CatalogPickEntry {
  key: string;
  section: string;
  description: string;
  itemCode: string;
  otherCode?: string;
  unitOfMeasure: string;
  parLevel: number;
  notes: string;
}

interface StoreCatalogPickerModalProps {
  open: boolean;
  onClose: () => void;
  storeRooms: StoreRoomList[];
  initialTargetRoomId: string;
  allStoreItems: InventoryItem[];
  defaultInspector: string;
  onAddSelectedItems: (items: Omit<InventoryItem, 'id'>[], targetRoomId: string) => void;
}

function makeItemSignature(description: string, itemCode: string, section: string): string {
  const normCode = itemCode === '—' ? '' : itemCode.trim().toLowerCase();
  return `${section.trim().toLowerCase()}|${description.trim().toLowerCase()}|${normCode}`;
}

export function StoreCatalogPickerModal({
  open,
  onClose,
  storeRooms,
  initialTargetRoomId,
  allStoreItems,
  defaultInspector,
  onAddSelectedItems,
}: StoreCatalogPickerModalProps) {
  const fallbackRoomId = storeRooms[0]?.id || DEFAULT_STORE_ROOM_ID;
  const resolvedInitialRoom = storeRooms.some((r) => r.id === initialTargetRoomId)
    ? initialTargetRoomId
    : fallbackRoomId;

  const [targetRoomId, setTargetRoomId] = useState<string>(resolvedInitialRoom);
  const [sectionFilter, setSectionFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [hideAlreadyAdded, setHideAlreadyAdded] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});

  // Build full pickable catalog: official hospital Store Checklist + any custom items added in any store room
  const fullCatalog = useMemo<CatalogPickEntry[]>(() => {
    const entries: CatalogPickEntry[] = [];
    const seenSignatures = new Set<string>();

    RAW_STORE_CHECKLIST_ITEMS.forEach((raw, idx) => {
      const sig = makeItemSignature(raw.description, raw.itemCode, raw.section);
      seenSignatures.add(sig);
      entries.push({
        key: `seed-${idx}`,
        section: raw.section,
        description: raw.description,
        itemCode: raw.itemCode || '—',
        otherCode: raw.otherCode,
        unitOfMeasure: 'pcs',
        parLevel: 0,
        notes: raw.otherCode ? `Other Code: ${raw.otherCode}` : '',
      });
    });

    allStoreItems.forEach((it) => {
      const sec = it.locationDetail?.trim() || STORE_SECTIONS[0];
      const sig = makeItemSignature(it.name, it.batchOrSerial, sec);
      if (seenSignatures.has(sig)) return;
      seenSignatures.add(sig);
      entries.push({
        key: `custom-${it.id}`,
        section: sec,
        description: it.name,
        itemCode: it.batchOrSerial || '—',
        otherCode: it.otherCode,
        unitOfMeasure: it.unitOfMeasure || 'pcs',
        parLevel: it.parLevel || 0,
        notes: it.notes || '',
      });
    });

    return entries;
  }, [allStoreItems]);

  // Signatures of items already in the selected target store room
  const existingInTargetSignatures = useMemo(() => {
    const set = new Set<string>();
    for (const it of allStoreItems) {
      const rid =
        it.storeRoomId && storeRooms.some((r) => r.id === it.storeRoomId)
          ? it.storeRoomId
          : fallbackRoomId;
      if (rid !== targetRoomId) continue;
      const sec = it.locationDetail?.trim() || STORE_SECTIONS[0];
      set.add(makeItemSignature(it.name, it.batchOrSerial, sec));
    }
    return set;
  }, [allStoreItems, targetRoomId, storeRooms, fallbackRoomId]);

  const catalogSections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sec of STORE_SECTIONS) counts.set(sec, 0);
    for (const entry of fullCatalog) {
      counts.set(entry.section, (counts.get(entry.section) || 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count > 0)
      .map(([name, count]) => ({ name, count }));
  }, [fullCatalog]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fullCatalog.filter((entry) => {
      if (sectionFilter !== 'All' && entry.section !== sectionFilter) return false;
      if (hideAlreadyAdded) {
        const sig = makeItemSignature(entry.description, entry.itemCode, entry.section);
        if (existingInTargetSignatures.has(sig)) return false;
      }
      if (q) {
        const hay =
          `${entry.description} ${entry.itemCode} ${entry.otherCode || ''} ${entry.section}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fullCatalog, sectionFilter, hideAlreadyAdded, existingInTargetSignatures, search]);

  const selectedEntries = useMemo(
    () => fullCatalog.filter((entry) => selectedKeys[entry.key]),
    [fullCatalog, selectedKeys]
  );

  const targetRoomName =
    storeRooms.find((r) => r.id === targetRoomId)?.name || 'Store Room';

  if (!open) return null;

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSelectAllVisible = () => {
    setSelectedKeys((prev) => {
      const next = { ...prev };
      for (const entry of visibleEntries) {
        const sig = makeItemSignature(entry.description, entry.itemCode, entry.section);
        if (!existingInTargetSignatures.has(sig)) {
          next[entry.key] = true;
        }
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedKeys({});
  };

  const handleConfirmAdd = () => {
    if (selectedEntries.length === 0) return;
    const today = getTodayIso();
    const payloads: Omit<InventoryItem, 'id'>[] = selectedEntries.map((entry) => ({
      categoryId: 'store',
      storeRoomId: targetRoomId,
      name: entry.description,
      unit: 'General Ward',
      locationDetail: entry.section,
      quantity: 0,
      parLevel: entry.parLevel,
      unitOfMeasure: entry.unitOfMeasure,
      batchOrSerial: entry.itemCode || '—',
      otherCode: entry.otherCode,
      expiryDate: null,
      secondExpiryDate: null,
      lastCheckedDate: today,
      lastCheckedBy: defaultInspector,
      notes: entry.notes,
    }));
    onAddSelectedItems(payloads, targetRoomId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-emerald-200 rounded-xl w-full max-w-4xl max-h-[88vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-white/20 ring-1 ring-white/30 flex items-center justify-center shrink-0">
              <ListChecks className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-white">
                Pick Items from Full Store List
              </h3>
              <p className="text-xs text-emerald-50/90 mt-0.5">
                Search or filter by category, check the items you need, and add them directly to{' '}
                <strong className="text-white">{targetRoomName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-md cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Store Room + Search + Controls */}
        <div className="px-5 py-3.5 bg-emerald-50/50 border-b border-emerald-100 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="text-xs font-semibold text-emerald-950 whitespace-nowrap">
                Add To Store Room:
              </label>
              <select
                value={targetRoomId}
                onChange={(e) => setTargetRoomId(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold text-emerald-950 bg-white border border-emerald-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {storeRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                ({existingInTargetSignatures.size} already in {targetRoomName})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search description or stock code..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-64 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={hideAlreadyAdded}
                  onChange={(e) => setHideAlreadyAdded(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                Hide already in {targetRoomName}
              </label>
            </div>
          </div>

          {/* Section Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSectionFilter('All')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                sectionFilter === 'All'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
              }`}
            >
              All Sections ({fullCatalog.length})
            </button>
            {catalogSections.map((sec) => (
              <button
                key={sec.name}
                type="button"
                onClick={() => setSectionFilter(sec.name)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  sectionFilter === sec.name
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                }`}
              >
                {sec.name} ({sec.count})
              </button>
            ))}
          </div>

          {/* Bulk Select Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-medium text-emerald-900 bg-white border border-emerald-200 hover:bg-emerald-100/70 rounded-md transition-colors cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                Select All Visible
              </button>
              {selectedEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Clear Selection
                </button>
              )}
            </div>
            <div className="text-slate-600">
              Showing{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {visibleEntries.length}
              </span>{' '}
              items ·{' '}
              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                {selectedEntries.length} selected
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Catalog List */}
        <div className="flex-1 overflow-y-auto">
          {visibleEntries.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-slate-800">No matching store items found</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing your search, switching section filter, or unchecking &ldquo;Hide already
                added&rdquo;.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-emerald-50 border-b border-emerald-200 text-[11px] font-semibold text-emerald-900">
                  <th className="py-2 px-4 w-10 text-center">Pick</th>
                  <th className="py-2 px-3 w-36">Stock No.</th>
                  <th className="py-2 px-3">Item Description</th>
                  <th className="py-2 px-3 w-44">Category Section</th>
                  <th className="py-2 px-4 w-32 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {visibleEntries.map((entry) => {
                  const checked = Boolean(selectedKeys[entry.key]);
                  const sig = makeItemSignature(entry.description, entry.itemCode, entry.section);
                  const alreadyInRoom = existingInTargetSignatures.has(sig);

                  return (
                    <tr
                      key={entry.key}
                      onClick={() => toggleKey(entry.key)}
                      className={`cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50/90 hover:bg-emerald-100/70'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleKey(entry.key)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${entry.description}`}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                        <div>{entry.itemCode}</div>
                        {entry.otherCode && (
                          <div className="text-[10px] text-slate-400">Other: {entry.otherCode}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {entry.description}
                      </td>
                      <td className="py-2 px-3 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                        {entry.section}
                      </td>
                      <td className="py-2 px-4 text-right whitespace-nowrap">
                        {alreadyInRoom ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <Check className="w-3 h-3" />
                            In {targetRoomName}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Available</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600">
            {selectedEntries.length === 0 ? (
              <span>Check one or more items from the list above to add them.</span>
            ) : (
              <span>
                Ready to add{' '}
                <strong className="font-mono text-emerald-700 tabular-nums">
                  {selectedEntries.length}
                </strong>{' '}
                {selectedEntries.length === 1 ? 'item' : 'items'} to{' '}
                <strong className="text-slate-900">{targetRoomName}</strong>.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-md transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedEntries.length === 0}
              onClick={handleConfirmAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer shadow-sm"
            >
              <ListChecks className="w-3.5 h-3.5" />
              Add {selectedEntries.length > 0 ? `${selectedEntries.length} ` : ''}Selected to{' '}
              {targetRoomName}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
