'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Custom dropdown — drop-in replacement for the native <select>.
 *
 * Props:
 *   value       – current value
 *   onChange    – (value: string) => void
 *   children    – <option> elements (value + text content)
 *   className   – extra class on the trigger wrapper
 *   disabled    – disables the trigger
 *   placeholder – shown when value is ''
 *   style       – inline style on the trigger wrapper
 */
export default function Select({ value, onChange, children, className = '', disabled = false, placeholder, style }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Parse <option> children into { value, label } objects
  const options = [];
  const nodes = Array.isArray(children) ? children.flat() : [children];
  nodes.forEach((child) => {
    if (!child || child.type !== 'option') return;
    const val = child.props.value ?? child.props.children;
    const label = child.props.children;
    options.push({ value: String(val ?? ''), label: String(label ?? '') });
  });

  const selected = options.find((o) => o.value === String(value ?? ''));
  const displayLabel = selected?.label || placeholder || options[0]?.label || '';

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  function pick(val) {
    onChange(val);
    setOpen(false);
  }

  return (
    <div ref={ref} className={`csel ${className}${open ? ' csel-open' : ''}${disabled ? ' csel-disabled' : ''}`} style={style}>
      <button
        type="button"
        className="csel-trigger"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="csel-value">{displayLabel}</span>
        <ChevronDown size={14} className="csel-chevron" />
      </button>

      {open && (
        <div className="csel-panel" role="listbox">
          {options.map((opt) => {
            const active = opt.value === String(value ?? '');
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                className={`csel-option${active ? ' csel-option-active' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); pick(opt.value); }}
              >
                <span>{opt.label}</span>
                {active && <Check size={13} className="csel-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
