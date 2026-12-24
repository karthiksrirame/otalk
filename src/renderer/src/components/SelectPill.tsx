import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
}

interface SelectPillProps {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  label: string
  disabled?: boolean
  title?: string
}

export function SelectPill({ value, onChange, options, label, disabled, title }: SelectPillProps) {
  return (
    <div className="relative inline-flex items-center" title={title}>
      <select
        aria-label={label}
        className="select-pill"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        strokeWidth={2.4}
        className="pointer-events-none absolute right-3 text-muted"
        aria-hidden="true"
      />
    </div>
  )
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  className = ''
}: {
  value: T
  onChange: (value: T) => void
  options: Array<{ value: T; label: ReactNode }>
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center rounded-full border border-line bg-ink p-1 ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-1.5 rounded-full font-semibold transition-colors ${
              size === 'sm' ? 'h-7 px-3 text-[11.5px]' : 'h-9 px-4 text-[12.5px]'
            } ${
              active
                ? 'bg-lilac text-void shadow-[0_4px_14px_-6px_rgba(201,184,255,0.7)]'
                : 'text-muted hover:text-paper'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
