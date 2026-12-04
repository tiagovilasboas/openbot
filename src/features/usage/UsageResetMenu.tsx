"use client";

import { useId, useState } from "react";
import type { BotProfile } from "../bots/bot-types.ts";
import type { UsageCopy } from "./usage-copy.ts";
import { UsageResetControl } from "./UsageResetControl.tsx";

const ALL = "";

/**
 * A secondary "Reset usage" action: it opens a small panel to pick all bots or
 * one, then asks once before erasing anything.
 */
export function UsageResetMenu({
  copy,
  bots,
  disabled,
  onResetBot,
  onResetAll,
}: {
  copy: UsageCopy;
  bots: readonly BotProfile[];
  disabled: boolean;
  onResetBot: (botId: string) => void;
  onResetAll: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState(ALL);
  const id = useId();
  const bot = bots.find((item) => item.id === scope);
  const target = scope === ALL || !bot ? null : bot;

  return (
    <div
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="min-h-10 whitespace-nowrap rounded-full border border-border px-3 text-sm font-medium text-muted transition-colors hover:text-foreground active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
      >
        {copy.resetMenu}
      </button>
      <div
        id={id}
        role="group"
        aria-label={copy.resetMenu}
        hidden={!open}
        className="absolute right-0 top-full z-30 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-2xl border border-border bg-surface p-3 shadow-lg"
      >
        <label className="flex flex-col gap-1 text-xs text-muted">
          {copy.resetScope}
          <select
            value={target ? target.id : ALL}
            onChange={(event) => setScope(event.target.value)}
            className="min-h-10 rounded-xl border border-border bg-background px-2 text-sm text-foreground"
          >
            <option value={ALL}>{copy.resetAllBots}</option>
            {bots.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <UsageResetControl
          key={target?.id ?? ALL}
          label={target ? copy.reset(target.name) : copy.resetAll}
          text={copy.resetShort}
          question={target ? copy.confirmBot : copy.confirmAll}
          confirmLabel={copy.confirmAction}
          cancelLabel={copy.cancel}
          onConfirm={() => {
            if (target) onResetBot(target.id);
            else onResetAll();
            setOpen(false);
          }}
        />
      </div>
    </div>
  );
}
