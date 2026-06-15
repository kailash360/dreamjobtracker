"use client";

import { useMemo, useState } from "react";

type Option = {
  key: string;
  label: string;
};

type MultiSelectDropdownProps = {
  name: string;
  placeholder: string;
  options: Option[];
  defaultValues?: string[];
};

export function MultiSelectDropdown({
  name,
  placeholder,
  options,
  defaultValues = [],
}: MultiSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>(defaultValues);

  const selectedLabels = useMemo(() => {
    const set = new Set(selected);
    return options.filter((option) => set.has(option.label)).map((option) => option.label);
  }, [options, selected]);

  function toggleValue(value: string) {
    setSelected((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  }

  return (
    <div className="multi-select">
      {selected.map((value) => (
        <input key={value} type="hidden" name={name} value={value} />
      ))}

      <button
        className="select multi-select-trigger"
        type="button"
        onClick={() => setIsOpen((value) => !value)}
      >
        {selectedLabels.length > 0 ? selectedLabels.join(", ") : placeholder}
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
