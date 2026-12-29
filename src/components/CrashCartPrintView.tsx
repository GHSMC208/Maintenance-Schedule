import type { CrashCartChecklist, CrashCartItemRow } from '../types/ward';
import {
  getCrashCartSlotExpirySeverity,
  normalizeDatesInText,
  parseCrashCartReferenceDate,
} from '../utils/dateUtils';

interface CrashCartPrintViewProps {
  cart: CrashCartChecklist;
}

function OfficialHeader() {
  return (
    <div className="mb-1 flex items-center justify-center shrink-0">
      <img
        src="/assets/gov_hospitals_header.png"
        alt="Government Hospitals"
        className="h-[46px] w-auto object-contain"
      />
    </div>
  );
}

const UNIFIED_EXPIRY_TEXT_CLASS =
  'appendix2-sans text-[9.5px] font-bold leading-tight tracking-[0.01em] tabular-nums';

function slotHighlightClass(slotValue: string, refDate: string): string {
  const sev = getCrashCartSlotExpirySeverity(slotValue, refDate);
  if (sev === 'expired') {
    return 'bg-[#fecaca] text-[#7f1d1d]';
  }
  if (sev === 'near-3m') {
    return 'bg-[#fef08a] text-black';
  }
  return 'text-black';
}

function getDefaultSlotCount(cellLayout: CrashCartItemRow['cellLayout']): number {
  switch (cellLayout) {
    case 'single':
      return 1;
    case 'pair':
      return 2;
    case 'triple':
      return 3;
    case 'split-2x2':
      return 4;
    case 'split-2x3':
      return 6;
  }
}

function renderDynamicExpiryGrid(slots: string[], refDate: string, compact = false) {
  const count = slots.length;
  const cols = count <= 2 ? 2 : count === 4 ? 2 : 3;
  const totalCells = Math.ceil(count / cols) * cols;
  const rows = totalCells / cols;
  const gridColClass = cols === 2 ? 'grid-cols-2' : 'grid-cols-3';
  const cellMinH = compact ? 'min-h-[15px]' : 'min-h-[16px]';

  return (
    <div className={`grid ${gridColClass} h-full`}>
      {Array.from({ length: totalCells }, (_, idx) => {
        const colIdx = idx % cols;
        const rowIdx = Math.floor(idx / cols);
        const borderRight = colIdx < cols - 1 ? 'border-r border-black ' : '';
        const borderBottom = rowIdx < rows - 1 ? 'border-b border-black ' : '';
        const val = idx < count ? normalizeDatesInText(slots[idx] || '') : '';
        return (
          <div
            key={idx}
            className={`${borderRight}${borderBottom}px-1 py-[1.5px] ${UNIFIED_EXPIRY_TEXT_CLASS} text-center ${cellMinH} flex items-center justify-center ${slotHighlightClass(val, refDate)}`}
          >
            {val}
          </div>
        );
      })}
    </div>
  );
}

function renderExpiryGrid(item: CrashCartItemRow, refDate: string, compact = false) {
  const minH = compact ? 'min-h-[16px]' : 'min-h-[19px]';

  if (item.slots.length > getDefaultSlotCount(item.cellLayout)) {
    return renderDynamicExpiryGrid(item.slots, refDate, compact);
  }

  if (item.cellLayout === 'single') {
    const val = normalizeDatesInText(item.slots[0] || '');
    const hl = slotHighlightClass(val, refDate);
    return (
      <div
        className={`px-1.5 py-0.5 ${UNIFIED_EXPIRY_TEXT_CLASS} text-center ${minH} h-full flex items-center justify-center ${hl}`}
      >
        {val}
      </div>
    );
  }

  if (item.cellLayout === 'pair') {
    const v0 = normalizeDatesInText(item.slots[0] || '');
    const v1 = normalizeDatesInText(item.slots[1] || '');
    const hl0 = slotHighlightClass(v0, refDate);
    const hl1 = slotHighlightClass(v1, refDate);
    return (
      <div className={`grid grid-cols-12 h-full ${minH}`}>
        <div
          className={`col-span-9 border-r border-black px-1.5 py-0.5 ${UNIFIED_EXPIRY_TEXT_CLASS} text-center flex items-center justify-center ${hl0}`}
        >
          {v0}
        </div>
        <div
          className={`col-span-3 px-1 py-0.5 ${UNIFIED_EXPIRY_TEXT_CLASS} text-center flex items-center justify-center ${hl1}`}
        >
          {v1}
        </div>
      </div>
    );
  }

  if (item.cellLayout === 'triple') {
    return (
      <div className={`grid grid-cols-3 h-full ${minH}`}>
        {[0, 1, 2].map((idx) => {
          const val = normalizeDatesInText(item.slots[idx] || '');
          return (
            <div
              key={idx}
              className={`${idx < 2 ? 'border-r border-black ' : ''}px-1 py-0.5 ${UNIFIED_EXPIRY_TEXT_CLASS} text-center flex items-center justify-center ${slotHighlightClass(val, refDate)}`}
            >
              {val}
            </div>
          );
        })}
      </div>
    );
  }

  if (item.cellLayout === 'split-2x2') {
    return (
      <div className="grid grid-cols-2 h-full">
        {[0, 1, 2, 3].map((idx) => {
          const borderRight = idx % 2 === 0 ? 'border-r border-black ' : '';
          const borderBottom = idx < 2 ? 'border-b border-black ' : '';
          const val = normalizeDatesInText(item.slots[idx] || '');
          return (
            <div
              key={idx}
              className={`${borderRight}${borderBottom}px-1 py-[1.5px] ${UNIFIED_EXPIRY_TEXT_CLASS} text-center min-h-[15px] flex items-center justify-center ${slotHighlightClass(val, refDate)}`}
            >
              {val}
            </div>
          );
        })}
      </div>
    );
  }

  // split-2x3
  return (
    <div className="grid grid-cols-3 h-full">
      {[0, 1, 2, 3, 4, 5].map((idx) => {
        const borderRight = idx % 3 < 2 ? 'border-r border-black ' : '';
        const borderBottom = idx < 3 ? 'border-b border-black ' : '';
        const val = normalizeDatesInText(item.slots[idx] || '');
        return (
          <div
            key={idx}
            className={`${borderRight}${borderBottom}px-1 py-[1.5px] ${UNIFIED_EXPIRY_TEXT_CLASS} text-center min-h-[15px] flex items-center justify-center ${slotHighlightClass(val, refDate)}`}
          >
            {val}
          </div>
        );
      })}
    </div>
  );
}

function renderPage23ExpiryGrid(item: CrashCartItemRow, refDate: string, compact = false) {
  if (item.slots.length > getDefaultSlotCount(item.cellLayout)) {
    return renderDynamicExpiryGrid(item.slots, refDate, compact);
  }
  if (item.cellLayout === 'pair') {
    const v0 = normalizeDatesInText(item.slots[0] || '');
    const v1 = normalizeDatesInText(item.slots[1] || '');
    return (
      <div className={`grid grid-cols-2 h-full ${compact ? 'min-h-[16px]' : 'min-h-[18px]'}`}>
        <div
          className={`border-r border-black px-1 py-[1.5px] ${UNIFIED_EXPIRY_TEXT_CLASS} text-center flex items-center justify-center ${slotHighlightClass(v0, refDate)}`}
        >
          {v0}
        </div>
        <div
          className={`px-1 py-[1.5px] ${UNIFIED_EXPIRY_TEXT_CLASS} text-center flex items-center justify-center ${slotHighlightClass(v1, refDate)}`}
        >
          {v1}
        </div>
      </div>
    );
  }
  return renderExpiryGrid(item, refDate, compact);
}

function SectionTablePage1({
  sideLabel,
  itemHeader,
  rows,
  refDate,
  flexGrowClass = 'flex-1',
}: {
  sideLabel: string;
  itemHeader: string;
  rows: CrashCartItemRow[];
  refDate: string;
  flexGrowClass?: string;
}) {
  return (
    <table className={`w-full border-collapse border border-black ${flexGrowClass}`}>
      <tbody>
        <tr>
          <td
            rowSpan={rows.length + 1}
            className="border border-black w-[38px] p-1 text-center align-middle"
          >
            <div className="appendix2-vertical text-[9.5px] font-bold leading-tight mx-auto whitespace-pre-line">
              {sideLabel}
            </div>
          </td>
          <th className="border border-black w-[24px] px-1 py-1 text-[9.5px] font-bold text-left">
            No
          </th>
          <th className="border border-black px-1.5 py-1 text-[10.5px] font-bold text-left">
            {itemHeader}
          </th>
          <th className="border border-black w-[74px] px-1 py-1 text-[9.5px] font-bold text-center">
            Quantity
          </th>
          <th className="border border-black w-[225px] px-1 py-1 text-[9.5px] font-bold text-center">
            Expiry Date
          </th>
        </tr>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="border border-black px-1 py-0.5 text-[8.5px] align-top">{row.no}</td>
            <td className="border border-black px-1.5 py-0.5 text-[10.5px] leading-snug align-middle">
              {row.name}
            </td>
            <td className="border border-black px-1 py-0.5 text-[10px] text-center leading-tight align-middle">
              {row.quantity}
            </td>
            <td className="border border-black p-0 align-middle">
              {renderExpiryGrid(row, refDate, false)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SectionTableMulti({
  sideLabel,
  itemHeader,
  rows,
  refDate,
  showHeader = true,
  compact = false,
  flexGrowClass = '',
}: {
  sideLabel: string;
  itemHeader: string;
  rows: CrashCartItemRow[];
  refDate: string;
  showHeader?: boolean;
  compact?: boolean;
  flexGrowClass?: string;
}) {
  const cellPy = compact ? 'py-[1px]' : 'py-[2px]';
  const itemText = compact ? 'text-[9.2px] leading-[1.15]' : 'text-[9.8px] leading-tight';

  return (
    <table className={`w-full border-collapse border border-black ${flexGrowClass}`}>
      <tbody>
        {showHeader && (
          <tr>
            <td
              rowSpan={rows.length + 1}
              className="border border-black w-[34px] p-0.5 text-center align-middle"
            >
              <div className="appendix2-vertical text-[9px] font-bold leading-tight mx-auto whitespace-pre-line">
                {sideLabel}
              </div>
            </td>
            <th className="border border-black w-[22px] px-1 py-[2px] text-[9px] font-bold text-left">
              No
            </th>
            <th className="border border-black px-1.5 py-[2px] text-[10px] font-bold text-left">
              {itemHeader}
            </th>
            <th className="border border-black w-[64px] px-1 py-[2px] text-[9px] font-bold text-center">
              Quantity
            </th>
            <th className="border border-black w-[245px] px-1 py-[2px] text-[9px] font-bold text-center">
              Expiry Date
            </th>
          </tr>
        )}
        {rows.map((row, idx) => (
          <tr key={row.id}>
            {!showHeader && idx === 0 && (
              <td
                rowSpan={rows.length}
                className="border border-black w-[34px] p-0.5 text-center align-middle"
              >
                <div className="appendix2-vertical text-[9px] font-bold leading-tight mx-auto whitespace-pre-line">
                  {sideLabel}
                </div>
              </td>
            )}
            <td className={`border border-black w-[22px] px-1 ${cellPy} text-[8px] align-top`}>
              {row.no}
            </td>
            <td className="border border-black p-0 align-middle">
              {row.hasExpirySubRow ? (
                <div>
                  <div className={`px-1.5 ${cellPy} ${itemText} border-b border-black`}>
                    {row.name}
                  </div>
                  <div className="px-1.5 py-[1px] text-[8px] font-bold leading-tight">Expiry</div>
                </div>
              ) : (
                <div className={`px-1.5 ${cellPy} ${itemText}`}>{row.name}</div>
              )}
            </td>
            <td
              className={`border border-black w-[64px] px-1 ${cellPy} text-[9px] text-center leading-tight align-middle`}
            >
              {row.quantity}
            </td>
            <td className="border border-black w-[245px] p-0 align-middle">
              {renderPage23ExpiryGrid(row, refDate, compact)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CrashCartPrintView({ cart }: CrashCartPrintViewProps) {
  const refDate = parseCrashCartReferenceDate(cart.checkDate);
  const bySection = (sec: CrashCartItemRow['sectionId']) =>
    cart.items.filter((it) => it.sectionId === sec);

  return (
    <div className="appendix2-sheet space-y-6 print:space-y-0">
      {/* ==================== PAGE 1 ==================== */}
      <div className="appendix2-page bg-white border border-slate-300 shadow-sm mx-auto">
        <OfficialHeader />

        <div className="flex items-baseline justify-between mb-0.5 shrink-0">
          <div className="text-[11px] font-bold underline">Appendix 2</div>
          <div className="appendix2-sans text-[8.5px] flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 bg-[#fef08a] border border-black" />
              <span>Near Expiry (&le; 3 months)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 bg-[#fecaca] border border-black" />
              <span>Expired</span>
            </span>
          </div>
        </div>
        <div className="text-center text-[12px] mb-1.5 shrink-0">
          Checklist Template – For Crash Cart &amp; Defibrillator - Adult/Pediatric
        </div>

        {/* Date / Next Due / Defib / Lock Number row */}
        <div className="flex items-center justify-between text-[11px] mb-1.5 gap-2 shrink-0">
          <div className="flex items-center gap-4">
            <span>
              Date:{' '}
              <span className="appendix2-sans text-[10.5px] ml-1">
                {normalizeDatesInText(cart.checkDate)}
              </span>
            </span>
            <span>
              Next Due:{' '}
              <span className="appendix2-sans text-[10.5px] ml-1">
                {normalizeDatesInText(cart.nextDueDate)}
              </span>
            </span>
            <span>
              Defib:{' '}
              <span className="appendix2-sans font-semibold text-[10.5px] ml-2">
                {cart.defibLabel}
              </span>
            </span>
          </div>
          <div className="border border-black px-2 py-0.5 text-[11px] min-w-[230px]">
            Lock number:{' '}
            <span className="appendix2-sans text-[10.5px] ml-1">{cart.lockNumber}</span>
          </div>
        </div>

        {/* Check Type Row */}
        <table className="w-full border-collapse border border-black mb-1.5 shrink-0">
          <tbody>
            <tr>
              <td className="border border-black w-[26px] text-center text-[10.5px] appendix2-sans py-0.5">
                {cart.weeklyCheck ? 'X' : ''}
              </td>
              <td className="border border-black px-2 py-0.5 text-[11px] font-bold w-[30%]">
                Weekly Check
              </td>
              <td className="border border-black w-[26px] text-center text-[10.5px] appendix2-sans py-0.5">
                {cart.followingUse ? 'X' : ''}
              </td>
              <td className="border border-black px-2 py-0.5 text-[11px] font-bold w-[30%]">
                Following Use
              </td>
              <td className="border border-black w-[26px] text-center text-[10.5px] appendix2-sans py-0.5">
                {cart.lockNotIntact ? 'X' : ''}
              </td>
              <td className="border border-black px-2 py-0.5 text-[11px] font-bold">
                Lock Not Intact
              </td>
            </tr>
          </tbody>
        </table>

        {/* 5 Full-Height Distributed Tables */}
        <div className="flex-1 flex flex-col justify-between gap-1.5">
          <SectionTablePage1
            sideLabel={'Top Shelf\n(Defibrillator)'}
            itemHeader="Defibrillator items"
            rows={bySection('top-shelf')}
            refDate={refDate}
            flexGrowClass="flex-[7]"
          />
          <SectionTablePage1
            sideLabel={'1st Drawer:\n(Core medications)'}
            itemHeader="Drugs Name"
            rows={bySection('drawer-1')}
            refDate={refDate}
            flexGrowClass="flex-[8]"
          />
          <SectionTablePage1
            sideLabel={'2nd Drawer:\n(Additional Medications)'}
            itemHeader="Drugs Name"
            rows={bySection('drawer-2')}
            refDate={refDate}
            flexGrowClass="flex-[6]"
          />
          <SectionTablePage1
            sideLabel={'In CAD\nCupboard'}
            itemHeader="Drugs Name"
            rows={bySection('cad-cupboard')}
            refDate={refDate}
            flexGrowClass="flex-[4]"
          />
          <SectionTablePage1
            sideLabel={'In\nFridge'}
            itemHeader="Drugs Name (Keep in fridge according to manufacture advice)"
            rows={bySection('fridge')}
            refDate={refDate}
            flexGrowClass="flex-[2]"
          />
        </div>
      </div>

      {/* ==================== PAGE 2 ==================== */}
      <div className="appendix2-page bg-white border border-slate-300 shadow-sm mx-auto">
        <OfficialHeader />

        <div className="flex-1 flex flex-col justify-between gap-1.5">
          <SectionTableMulti
            sideLabel={'3rd drawer:\n(Breathing/Airway)'}
            itemHeader="Breathing/Airway Items"
            rows={bySection('drawer-3')}
            refDate={refDate}
            compact={true}
            flexGrowClass="flex-1"
          />

          <SectionTableMulti
            sideLabel={'4th drawer:\nCirculation & IV.'}
            itemHeader="Circulation and IV Items"
            rows={bySection('drawer-4-p1')}
            refDate={refDate}
            compact={true}
            flexGrowClass="flex-1"
          />
        </div>
      </div>

      {/* ==================== PAGE 3 ==================== */}
      <div className="appendix2-page bg-white border border-slate-300 shadow-sm mx-auto">
        <OfficialHeader />

        <div className="flex-1 flex flex-col justify-between gap-1">
          <SectionTableMulti
            sideLabel=""
            itemHeader="Circulation and IV Items"
            rows={bySection('drawer-4-p2')}
            refDate={refDate}
            showHeader={false}
            compact={true}
            flexGrowClass="flex-1"
          />

          <SectionTableMulti
            sideLabel={'In\nTreatment\nRoom'}
            itemHeader="Additional Accessory Items"
            rows={bySection('treatment-room')}
            refDate={refDate}
            compact={true}
            flexGrowClass="flex-1"
          />

          <SectionTableMulti
            sideLabel={'Emergency C\nSection'}
            itemHeader="Items"
            rows={bySection('emergency-c')}
            refDate={refDate}
            compact={true}
            flexGrowClass="flex-1"
          />

          <SectionTableMulti
            sideLabel={'Side of\nThe Cart'}
            itemHeader="Extras"
            rows={bySection('side-cart')}
            refDate={refDate}
            compact={true}
            flexGrowClass="flex-1"
          />

          {/* Comments & Sign-Off Boxes */}
          <table className="w-full border-collapse border border-black text-[10px] shrink-0">
            <tbody>
              <tr>
                <td className="border border-black p-1.5 align-top w-[68%] h-[64px]">
                  <div className="font-normal">Comments:</div>
                  <div className="appendix2-sans text-[8px] leading-snug mt-0.5">
                    {cart.staffNurseComment}
                  </div>
                </td>
                <td className="border border-black p-1.5 text-center align-middle w-[16%] text-[8.5px] leading-tight">
                  Staff Nurse Name &amp; Signature
                </td>
                <td className="border border-black p-1.5 align-top w-[16%] appendix2-sans text-[9px]">
                  {cart.staffNurseName}
                </td>
              </tr>

              <tr>
                <td className="border border-black p-1.5 align-top h-[48px]">
                  <div>Comments:</div>
                  <div className="appendix2-sans text-[8px] leading-snug mt-0.5">
                    {cart.supervisorComment}
                  </div>
                </td>
                <td className="border border-black p-1.5 text-center align-middle text-[8.5px] leading-tight">
                  Nurse Supervisor Name and Signature
                </td>
                <td className="border border-black p-1.5 align-top appendix2-sans text-[9px]">
                  {cart.supervisorName}
                </td>
              </tr>

              <tr>
                <td className="border border-black p-1.5 align-top h-[48px]">
                  <div>Comments:</div>
                  <div className="appendix2-sans text-[8px] leading-snug mt-0.5">
                    {cart.headNurseComment}
                  </div>
                </td>
                <td className="border border-black p-1.5 text-center align-middle text-[8.5px] leading-tight">
                  Head Nurse Name and Signature
                </td>
                <td className="border border-black p-1.5 align-top appendix2-sans text-[9px]">
                  {cart.headNurseName}
                </td>
              </tr>
            </tbody>
          </table>

          {cart.staffCommentsContinued && (
            <div className="appendix2-sans text-[8px] leading-snug shrink-0">
              Staff comments continued: {cart.staffCommentsContinued}
            </div>
          )}
        </div>
      </div>

      {/* ==================== PAGE 4 ==================== */}
      <div className="appendix2-page bg-white border border-slate-300 shadow-sm mx-auto">
        <OfficialHeader />

        <table className="w-full border-collapse border border-black mt-3 text-[11px]">
          <tbody>
            <tr>
              <td className="border border-black p-3">
                <div className="mb-4">
                  Pharmacist name (Monthly Check):{' '}
                  <span className="appendix2-sans text-[10.5px] ml-2">{cart.pharmacistName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    Signature:{' '}
                    <span className="appendix2-sans text-[10.5px] ml-2">
                      {cart.pharmacistSignature}
                    </span>
                  </div>
                  <div className="min-w-[200px]">
                    Date:{' '}
                    <span className="appendix2-sans text-[10.5px] ml-3">
                      {cart.pharmacistDate || '/       /'}
                    </span>
                  </div>
                </div>
              </td>
            </tr>

            <tr>
              <td className="border border-black p-3">
                <div className="mb-4">
                  Medical Equipment Staff Name (Twice a year and whenever required):{' '}
                  <span className="appendix2-sans text-[10.5px] ml-2">{cart.biomedName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    Signature:{' '}
                    <span className="appendix2-sans text-[10.5px] ml-2">
                      {cart.biomedSignature}
                    </span>
                  </div>
                  <div className="min-w-[200px]">
                    Date:{' '}
                    <span className="appendix2-sans text-[10.5px] ml-3">
                      {cart.biomedDate || '/       /'}
                    </span>
                  </div>
                </div>
              </td>
            </tr>

            <tr>
              <td className="border border-black p-3">
                <div className="mb-4">
                  Quality Management Nursing Staff Name (Twice a year and whenever required):{' '}
                  <span className="appendix2-sans text-[10.5px] ml-2">{cart.qualityNurseName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    Signature:{' '}
                    <span className="appendix2-sans text-[10.5px] ml-2">
                      {cart.qualityNurseSignature}
                    </span>
                  </div>
                  <div className="min-w-[200px]">
                    Date:{' '}
                    <span className="appendix2-sans text-[10.5px] ml-3">
                      {cart.qualityNurseDate || '/       /'}
                    </span>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
