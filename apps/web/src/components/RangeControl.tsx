import React from 'react';

interface RangeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  presets?: number[];
  hint?: string;
  onChange: (next: number) => void;
  formatValue?: (v: number) => string;
}

export function RangeControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  presets = [],
  hint,
  onChange,
  formatValue,
}: RangeControlProps) {
  const safeVal = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  const pct = max > min ? ((safeVal - min) * 100) / (max - min) : 0;
  const display = formatValue ? formatValue(safeVal) : `${safeVal}${unit ? ` ${unit}` : ''}`;

  return (
    <div className="range-ctrl">
      <div className="range-ctrl-head">
        <div>
          <label className="range-ctrl-label">{label}</label>
          {hint && <div className="range-ctrl-hint">{hint}</div>}
        </div>
        <div className="range-ctrl-val-wrap">
          <button
            type="button"
            className="stepper-mini"
            aria-label={`Decrease ${label}`}
            onClick={() => onChange(Math.max(min, Number((safeVal - step).toFixed(2))))}
          >
            −
          </button>
          <span className="range-ctrl-badge tabular">{display}</span>
          <button
            type="button"
            className="stepper-mini"
            aria-label={`Increase ${label}`}
            onClick={() => onChange(Math.min(max, Number((safeVal + step).toFixed(2))))}
          >
            +
          </button>
        </div>
      </div>

      <input
        type="range"
        className="range-slider"
        min={min}
        max={max}
        step={step}
        value={safeVal}
        style={{ background: `linear-gradient(90deg, var(--primary) ${pct}%, #DCE6F0 ${pct}%)` }}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
      />

      {presets.length > 0 && (
        <div className="preset-chips">
          {presets.map((p) => {
            const active = Math.abs(safeVal - p) < 0.001;
            const pLabel = formatValue ? formatValue(p) : `${p}${unit ? ` ${unit}` : ''}`;
            return (
              <button
                key={p}
                type="button"
                className={`preset-chip ${active ? 'active' : ''}`}
                onClick={() => onChange(p)}
              >
                {pLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
