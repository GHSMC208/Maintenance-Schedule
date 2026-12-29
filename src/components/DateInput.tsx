import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatSlashDate, parseDisplayDateToIso } from '../utils/dateUtils';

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
 * Date input that always displays and accepts dd/mm/yyyy (and optionally mm/yyyy),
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
  const nativePickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focused) {
      setText(formatSlashDate(value));
    }
  }, [value, focused]);

  const handleTextChange = (raw: string) => {
    setText(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    const parsed = parseDisplayDateToIso(trimmed, allowMonthYear);
    if (parsed) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = text.trim();
    if (!trimmed) {
      onChange('');
      setText('');
      return;
    }
    const parsed = parseDisplayDateToIso(trimmed, allowMonthYear);
    if (parsed) {
      onChange(parsed);
      setText(formatSlashDate(parsed));
    } else {
      // Revert to last valid canonical value
      setText(formatSlashDate(value));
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
        inputMode="numeric"
        value={text}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={effectivePlaceholder}
        onFocus={() => setFocused(true)}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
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
