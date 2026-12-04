"use client";

import type { ReactNode } from "react";
import { ListBox, Select } from "@heroui/react";
import { CheckIcon } from "./FieldIcons.tsx";

export interface SelectOption {
  id: string;
  name: string;
  description?: string;
  badge?: string;
  /** Shown before the name, e.g. a color swatch. */
  leading?: ReactNode;
}

interface OptionSelectProps {
  /** Accessible name when there is no visible label. */
  label?: string;
  /** The id of a visible label element. */
  labelledBy?: string;
  placeholder: string;
  options: SelectOption[];
  /** The chosen option's id, or null when none matches. */
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function OptionText({ option }: { option: SelectOption }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      {option.leading}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">
          {option.name}
        </span>
        {option.description && (
          <span className="block truncate text-xs text-muted">
            {option.description}
          </span>
        )}
      </span>
      {option.badge && (
        <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-foreground">
          {option.badge}
        </span>
      )}
    </span>
  );
}

/** A compact select menu for a short list: name, description, badge, swatch. */
export function OptionSelect({
  label,
  labelledBy,
  placeholder,
  options,
  selectedId,
  onSelect,
}: OptionSelectProps) {
  return (
    <Select.Root
      aria-label={label}
      aria-labelledby={labelledBy}
      placeholder={placeholder}
      selectedKey={selectedId}
      onSelectionChange={(key) => {
        if (key !== null) onSelect(String(key));
      }}
      className="w-full"
    >
      <Select.Trigger className="flex min-h-11 w-full items-center gap-2 rounded-xl md:min-h-10 border border-border bg-surface px-3 py-1.5 text-start outline-none transition-colors hover:bg-surface-secondary data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-bot-accent">
        <Select.Value className="flex min-w-0 flex-1 items-center text-sm text-muted">
          {({ isPlaceholder, selectedItem }) => {
            const option = options.find(
              (o) => o.id === (selectedItem as { id?: string } | null)?.id,
            );
            return isPlaceholder || !option ? (
              placeholder
            ) : (
              <OptionText option={option} />
            );
          }}
        </Select.Value>
        <Select.Indicator className="size-4 shrink-0 text-muted" />
      </Select.Trigger>
      <Select.Popover className="max-h-72 w-(--trigger-width) min-w-48 overflow-auto rounded-xl border border-border bg-overlay p-1 shadow-lg">
        <ListBox
          aria-label={label}
          aria-labelledby={labelledBy}
          items={options}
          className="outline-none"
        >
          {(option: SelectOption) => (
            <ListBox.Item
              id={option.id}
              textValue={option.name}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 outline-none data-[focused=true]:bg-surface-secondary data-[hovered=true]:bg-surface-secondary"
            >
              <OptionText option={option} />
              <ListBox.ItemIndicator>
                {({ isSelected }) =>
                  isSelected ? (
                    <CheckIcon className="size-4 text-bot-accent" />
                  ) : (
                    <span className="size-4" />
                  )
                }
              </ListBox.ItemIndicator>
            </ListBox.Item>
          )}
        </ListBox>
      </Select.Popover>
    </Select.Root>
  );
}
