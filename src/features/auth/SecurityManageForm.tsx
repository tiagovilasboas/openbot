"use client";

import { useState } from "react";
import { FIELD_CLASS, FormField } from "@/shared/ui/FormField.tsx";
import { SecretInput } from "@/shared/ui/SecretInput.tsx";
import type { ChatLanguage } from "../chat/respond-to-message.ts";
import { getSecurityCopy } from "./security-copy.ts";

export interface SecurityManageFormProps {
  language: ChatLanguage;
  /** Which form the lock row opened. */
  hint: string | null;
  panel: "change" | "remove";
  onClose: () => void;
  onRemovePassword: (currentPassword: string) => Promise<boolean>;
  onChangePassword: (
    current: string,
    newPass: string,
    newHint?: string,
  ) => Promise<boolean>;
  onFeedback: (error: string | null, success: string | null) => void;
}

export function SecurityManageForm({
  language,
  hint,
  panel,
  onClose,
  onRemovePassword,
  onChangePassword,
  onFeedback,
}: SecurityManageFormProps) {
  const c = getSecurityCopy(language);

  const [currentPassword, setCurrentPassword] = useState("");
  const [updatedPassword, setUpdatedPassword] = useState("");
  const [updatedConfirm, setUpdatedConfirm] = useState("");
  const [updatedHint, setUpdatedHint] = useState(hint || "");
  const [removePassword, setRemovePassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRemove(e: React.FormEvent) {
    e.preventDefault();
    onFeedback(null, null);
    if (!removePassword) {
      onFeedback(c.needCurrent, null);
      return;
    }

    setLoading(true);
    try {
      const ok = await onRemovePassword(removePassword);
      if (ok) {
        onFeedback(null, c.removeDone);
        setRemovePassword("");
        onClose();
      } else {
        onFeedback(c.wrongCurrent, null);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleChange(e: React.FormEvent) {
    e.preventDefault();
    onFeedback(null, null);
    if (!currentPassword) {
      onFeedback(c.needCurrent, null);
      return;
    }
    if (updatedPassword.length < 4) {
      onFeedback(c.newTooShort, null);
      return;
    }
    if (updatedPassword !== updatedConfirm) {
      onFeedback(c.newMismatch, null);
      return;
    }

    setLoading(true);
    try {
      const ok = await onChangePassword(
        currentPassword,
        updatedPassword,
        updatedHint,
      );
      if (ok) {
        onFeedback(null, c.changeDone);
        setCurrentPassword("");
        setUpdatedPassword("");
        setUpdatedConfirm("");
        onClose();
      } else {
        onFeedback(c.wrongCurrent, null);
      }
    } finally {
      setLoading(false);
    }
  }

  const secretProps = { showLabel: c.showSecret, hideLabel: c.hideSecret };

  return (
    <div className="flex flex-col gap-3">
      {panel === "change" && (
        <form onSubmit={handleChange} className="flex flex-col gap-3 md:gap-4">
          <h4 className="text-sm font-semibold text-foreground md:text-[15px]">
            {c.changeTitle}
          </h4>
          <FormField label={c.currentLabel}>
            {(control) => (
              <SecretInput
                {...control}
                {...secretProps}
                value={currentPassword}
                onChange={setCurrentPassword}
                autoComplete="current-password"
              />
            )}
          </FormField>
          <FormField label={c.newLabel} helper={c.passwordHelper}>
            {(control) => (
              <SecretInput
                {...control}
                {...secretProps}
                value={updatedPassword}
                onChange={setUpdatedPassword}
                autoComplete="new-password"
              />
            )}
          </FormField>
          <FormField label={c.confirmNewLabel}>
            {(control) => (
              <SecretInput
                {...control}
                {...secretProps}
                value={updatedConfirm}
                onChange={setUpdatedConfirm}
                autoComplete="new-password"
              />
            )}
          </FormField>
          <FormField label={c.newHintLabel}>
            {(control) => (
              <input
                {...control}
                type="text"
                value={updatedHint}
                onChange={(e) => setUpdatedHint(e.target.value)}
                placeholder={c.hintPlaceholder}
                className={FIELD_CLASS}
              />
            )}
          </FormField>
          <button
            type="submit"
            disabled={loading || !currentPassword || !updatedPassword}
            className="min-h-10 w-full rounded-full bg-foreground px-6 text-sm font-semibold text-background transition-opacity hover:opacity-90 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 md:ms-auto md:w-fit"
          >
            {loading ? c.updating : c.update}
          </button>
        </form>
      )}
      {panel === "remove" && (
        <form onSubmit={handleRemove} className="flex flex-col gap-3 md:gap-4">
          <p className="text-xs text-subtle md:text-[13px]">{c.removeHelper}</p>
          <FormField label={c.removeCurrentLabel}>
            {(control) => (
              <SecretInput
                {...control}
                {...secretProps}
                value={removePassword}
                onChange={setRemovePassword}
                autoComplete="current-password"
              />
            )}
          </FormField>
          <div className="flex gap-2 md:justify-end">
            <button
              type="button"
              onClick={() => {
                setRemovePassword("");
                onClose();
              }}
              className="min-h-10 flex-1 rounded-full border border-border bg-surface px-5 text-sm font-medium text-foreground active:scale-[0.97] md:flex-none"
            >
              {c.cancel}
            </button>
            <button
              type="submit"
              disabled={loading || !removePassword}
              className="min-h-10 flex-1 rounded-full bg-danger px-5 text-sm font-semibold text-background active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 md:flex-none"
            >
              {loading ? c.removing : c.removeConfirm}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
