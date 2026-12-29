import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import {
  autoCorrectDateInput,
  formatSlashDate,
  parseDisplayDateToIso,
} from '../utils/dateUtils';

interface DateInputProps {
  value: string; // canonical YYYY-MM-DD or ''
  onChange: (isoValue: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  allowMonthYear?: boolean;
  className?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
}

/**
 * Date input that always displays and auto-corrects to dd/mm/yyyy (or mm/yyyy when allowMonthYear),
 * while storing canonical YYYY-MM-DD in state and providing a native calendar picker trigger.
 */
export function DateInput({
  value,
  onChange,
  placeholder,
  required,
  disabled,
  allowMonthYear = false,
  className = '',
  id,
  name,
  'aria-label': ariaLabel,
}: DateInputProps) {
  const [text, setText] = useState<string>(() => formatSlashDate(value));
  const [focused, setFocused] = useState(false);
  const [preferMonthYearDisplay, setPreferMonthYearDisplay] = useState(false);
  const nativePickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focused) {
      if (preferMonthYearDisplay && allowMonthYear && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        setText(`${value.slice(5, 7)}/${value.slice(0, 4)}`);
      } else {
        setText(formatSlashDate(value));
      }
    }
  }, [value, focused, preferMonthYearDisplay, allowMonthYear]);

  const commitAutoCorrected = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setPreferMonthYearDisplay(false);
      onChange('');
      setText('');
      return;
    }

    const corrected = autoCorrectDateInput(trimmed, allowMonthYear ? 'date-or-month' : 'date');
    const parsed = parseDisplayDateToIso(corrected, allowMonthYear);
    if (parsed) {
      const isMonthYear = allowMonthYear && /^\d{2}\/\d{4}$/.test(corrected);
      setPreferMonthYearDisplay(isMonthYear);
      onChange(parsed);
      setText(isMonthYear ? corrected : formatSlashDate(parsed));
    } else {
      setPreferMonthYearDisplay(false);
      setText(formatSlashDate(value));
    }
  };

  const handleTextChange = (raw: string) => {
    // Auto-normalize separators immediately when user types '.' or '-' instead of '/'
    // (only for numeric-only prefixes like "28-12" or "28.12", leaving named dates untouched until blur)
    const cleaned = /^[\d\s./-]+$/.test(raw) ? raw.replace(/[.-]/g, '/') : raw;
    setText(cleaned);

    const trimmed = cleaned.trim();
    if (!trimmed) {
      setPreferMonthYearDisplay(false);
      onChange('');
      return;
    }

    // Only propagate live ISO update when input already forms a complete valid 4-digit year date
    // so mid-typing (e.g. "28/12/20") doesn't prematurely expand "20" to 2020 before user types "26"
    if (
      /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed) ||
      (allowMonthYear && /^\d{1,2}\/\d{4}$/.test(trimmed)) ||
      /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ) {
      const parsed = parseDisplayDateToIso(trimmed, allowMonthYear);
      if (parsed) {
        onChange(parsed);
      }
    }
  };

  const handleBlur = () => {
    setFocused(false);
    commitAutoCorrected(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      commitAutoCorrected(text);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted && pasted.trim()) {
      e.preventDefault();
      commitAutoCorrected(pasted);
    }
  };

  const openPicker = () => {
    if (disabled) return;
    const input = nativePickerRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
      } else {
        input.focus();
        input.click();
      }
    } catch {
      input.focus();
      input.click();
    }
  };

  const effectivePlaceholder =
    placeholder || (allowMonthYear ? 'dd/mm/yyyy or mm/yyyy' : 'dd/mm/yyyy');

  return (
    <div className="relative flex items-center w-full">
      <input
        id={id}
        name={name}
        type="text"
        inputMode="text"
        value={text}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={effectivePlaceholder}
        onFocus={() => setFocused(true)}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        className={`${className} pr-8 font-mono tabular-nums`}
      />
      <input
        ref={nativePickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
        onChange={(e) => {
          const iso = e.target.value;
          setPreferMonthYearDisplay(false);
          onChange(iso);
          setText(formatSlashDate(iso));
        }}
        className="sr-only"
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={openPicker}
        title="Pick date from calendar"
        className="absolute right-2 p-0.5 text-slate-400 hover:text-teal-700 disabled:opacity-40 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
