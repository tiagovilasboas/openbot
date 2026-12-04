"use client";

import { ListBox, Select } from "@heroui/react";
import { CheckIcon } from "@/shared/ui/FieldIcons.tsx";

export interface ConnectionOption {
  id: string;
  name: string;
  description: string;
  badge?: string;
}

interface ConnectionSelectProps {
  label: string;
  placeholder: string;
  options: ConnectionOption[];
  /** The chosen option's id, or null when the URL matches none of them. */
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function OptionText({ option }: { option: ConnectionOption }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">
          {option.name}
        </span>
        <span className="block truncate text-xs text-muted">
          {option.description}
        </span>
      </span>
      {option.badge && (
        <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-foreground">
          {option.badge}
        </span>
      )}
    </span>
  );
}

/** The router connection as one dropdown: name, description and badge. */
export function ConnectionSelect({
  label,
  placeholder,
  options,
  selectedId,
  onSelect,
}: ConnectionSelectProps) {
  return (
    <Select.Root
      aria-label={label}
      placeholder={placeholder}
      selectedKey={selectedId}
      onSelectionChange={(key) => {
        if (key !== null) onSelect(String(key));
      }}
      className="w-full"
    >
      <Select.Trigger className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 text-start outline-none transition-colors hover:bg-surface-secondary data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-bot-accent">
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
      <Select.Popover className="max-h-72 w-(--trigger-width) overflow-auto rounded-xl border border-border bg-overlay p-1 shadow-lg">
        <ListBox aria-label={label} items={options} className="outline-none">
          {(option: ConnectionOption) => (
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
