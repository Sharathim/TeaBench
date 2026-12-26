import { CalendarDays, ChevronLeft, ChevronRight, Minus, Plus, Search } from 'lucide-react';
import { useId, useState } from 'react';
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { formatNumber, parseNumber } from '../lib/money';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'prefix' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  hint?: ReactNode;
  error?: string | undefined;
  prefix?: string;
  suffix?: string;
  suggestions?: string[];
}

export function TextField({ label, value, onChange, optional, hint, error, prefix, suffix, suggestions, ...rest }: TextFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label} {optional && <span className="optional">(optional)</span>}
      </label>
      <div className="input-wrap">
        <input
          {...rest}
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="input"
          style={{
            // Leaves room for "₹" as well as "AED", and for "cups" as well as "packets".
            ...(prefix && { paddingLeft: `calc(${prefix.length}ch + 24px)` }),
            ...(suffix && { paddingRight: `calc(${suffix.length}ch + 20px)` }),
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          list={suggestions && `${id}-list`}
          autoComplete={rest.autoComplete ?? 'off'}
        />
        {prefix && <span className="affix">{prefix}</span>}
        {suffix && <span className="affix affix-end">{suffix}</span>}
      </div>
      {suggestions && (
        <datalist id={`${id}-list`}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
      {note && (
        <p id={noteId} className={error ? 'field-error' : 'field-hint'}>
          {note}
        </p>
      )}
    </div>
  );
}

/** An amount or quantity. Phones show the number pad. */
export const NumberField = (props: TextFieldProps) => <TextField inputMode="decimal" {...props} />;

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  wide?: boolean;
}

export function Segmented<T extends string>({ label, value, options, onChange, wide }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div className={wide ? 'segmented segmented-wide' : 'segmented'} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

interface SearchBoxProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  inputMode?: 'search' | 'numeric';
}

export function SearchBox({ label, value, onChange, onEnter, inputRef, inputMode = 'search' }: SearchBoxProps) {
  return (
    <div className="search">
      <Search size={19} aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        inputMode={inputMode}
        enterKeyHint={onEnter ? 'enter' : 'search'}
        className="input"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onEnter?.();
          if (event.key === 'Escape' && value) onChange('');
        }}
      />
    </div>
  );
}

interface QtyStepperProps {
  /** What is being counted, for screen readers. */
  name: string;
  value: number;
  step: number;
  onChange: (value: number) => void;
}

export function QtyStepper({ name, value, step, onChange }: QtyStepperProps) {
  // While typing, the text is kept as typed so "0." or an empty box does not jump around.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(value - step)} aria-label={`Less ${name}`}>
        <Minus size={18} />
      </button>
      <input
        inputMode="decimal"
        aria-label={`Quantity of ${name}`}
        value={typed ?? formatNumber(value).replaceAll(',', '')}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setTyped(event.target.value);
          const next = parseNumber(event.target.value);
          if (next !== null && next > 0) onChange(next);
        }}
        onBlur={() => {
          if (typed !== null && parseNumber(typed) === 0) onChange(0);
          setTyped(null);
        }}
      />
      <button type="button" onClick={() => onChange(value + step)} aria-label={`More ${name}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}

interface DateButtonProps {
  label: string;
  value: string;
  max: string;
  onChange: (day: string) => void;
}

/** A calendar button that opens the device's own date picker. */
export function DateButton({ label, value, max, onChange }: DateButtonProps) {
  return (
    <span className="btn date-btn">
      <CalendarDays size={20} aria-hidden="true" />
      <input
        type="date"
        aria-label={label}
        value={value}
        max={max}
        onChange={(event) => {
          // Half-typed years such as 0002 are not a choice yet.
          if (event.target.value >= '2000') onChange(event.target.value);
        }}
        onClick={(event) => {
          try {
            event.currentTarget.showPicker();
          } catch {
            // Older browsers open the picker by themselves.
          }
        }}
      />
    </span>
  );
}

interface PeriodStepperProps {
  title: string;
  detail?: string | undefined;
  onPrevious: () => void;
  /** Left out on the latest period, because the future has no sales. */
  onNext: (() => void) | undefined;
}

export function PeriodStepper({ title, detail, onPrevious, onNext }: PeriodStepperProps) {
  return (
    <div className="period">
      <button type="button" className="icon-btn" onClick={onPrevious} aria-label="Earlier">
        <ChevronLeft size={22} />
      </button>
      <div className="period-title" aria-live="polite">
        <strong>{title}</strong>
        {detail && <span className="small muted">{detail}</span>}
      </div>
      <button type="button" className="icon-btn" onClick={onNext} disabled={!onNext} aria-label="Later">
        <ChevronRight size={22} />
      </button>
    </div>
  );
}
