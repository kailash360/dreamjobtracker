"use client";

import { useMemo, useState } from "react";

type Option = {
  key: string;
  label: string;
};

type MultiSelectDropdownProps = {
  name?: string;
  placeholder: string;
  options: Option[];
  defaultValues?: string[];
  selectedValues?: string[];
  onChange?: (values: string[]) => void;
};

export function MultiSelectDropdown({
  name,
  placeholder,
  options,
  defaultValues = [],
  selectedValues,
  onChange,
}: MultiSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [internalSelected, setInternalSelected] = useState<string[]>(defaultValues);
  const isControlled = Array.isArray(selectedValues);
  const selected = isControlled ? selectedValues : internalSelected;

  const selectedLabels = useMemo(() => {
    const set = new Set(selected);
    return options.filter((option) => set.has(option.label)).map((option) => option.label);
  }, [options, selected]);

  function toggleValue(value: string) {
    const next = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];
    if (isControlled) {
      onChange?.(next);
      return;
    }
    setInternalSelected(next);
  }

  return (
    <div className="multi-select">
      {name
        ? selected.map((value) => (
            <input key={value} type="hidden" name={name} value={value} />
          ))
        : null}

      <button
        className="select multi-select-trigger"
        type="button"
        onClick={() => setIsOpen((value) => !value)}
      >
        <span className="multi-select-trigger-label">{selectedLabels.length > 0 ? selectedLabels.join(", ") : placeholder}</span>
        <span className="multi-select-caret" aria-hidden="true">▾</span>
      </button>

      {isOpen ? (
        <div className="multi-select-panel">
          {options.map((option) => {
            const checked = selected.includes(option.label);
            return (
              <label key={option.key} className="multi-select-option">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleValue(option.label)}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
