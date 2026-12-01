"use client";

import type { getBackupCopy } from "./backup-copy.ts";

const BUTTON =
  "min-h-10 rounded-full px-5 text-sm font-semibold transition-opacity hover:opacity-90 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40";
const FIELD =
  "min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-[15px] text-foreground placeholder:text-subtle";

/** Asks for the passphrase of an encrypted backup before it can be read. */
export function BackupUnlockForm({
  copy,
  passphrase,
  busy,
  onChange,
  onSubmit,
  onCancel,
}: {
  copy: ReturnType<typeof getBackupCopy>;
  passphrase: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-[15px] font-medium">{copy.unlockTitle}</p>
      <input
        type="password"
        autoComplete="off"
        aria-label={copy.unlockLabel}
        placeholder={copy.unlockLabel}
        value={passphrase}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD}
      />
      <div className="flex flex-col gap-2 md:flex-row md:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className={`${BUTTON} border border-border text-foreground`}
        >
          {copy.cancel}
        </button>
        <button
          type="submit"
          disabled={busy || !passphrase}
          className={`${BUTTON} bg-foreground text-background`}
        >
          {busy ? copy.unlocking : copy.unlockAction}
        </button>
      </div>
    </form>
  );
}
