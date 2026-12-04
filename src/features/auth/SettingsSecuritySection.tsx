"use client";

import { useEffect, useRef, useState } from "react";
import { fillCopy } from "@/features/model/settings-copy.ts";
import { AlertIcon, CheckIcon, LockIcon } from "@/shared/ui/FieldIcons.tsx";
import { FIELD_CLASS, FormField } from "@/shared/ui/FormField.tsx";
import { SecretInput } from "@/shared/ui/SecretInput.tsx";
import type { ChatLanguage } from "../chat/respond-to-message.ts";
import { ToolGrantsSection } from "../tools/client/ToolGrantsSection.tsx";
import { ToolLevelsSection } from "../tools/client/ToolLevelsSection.tsx";
import { SecurityManageForm } from "./SecurityManageForm.tsx";
import { getSecurityCopy } from "./security-copy.ts";

export interface SettingsSecuritySectionProps {
  language: ChatLanguage;
  hasPassword: boolean;
  hint: string | null;
  onSetupPassword: (password: string, hint?: string) => Promise<boolean>;
  onRemovePassword: (currentPassword: string) => Promise<boolean>;
  onChangePassword: (
    current: string,
    newPass: string,
    newHint?: string,
  ) => Promise<boolean>;
}

export function SettingsSecuritySection({
  language,
  hasPassword,
  hint,
  onSetupPassword,
  onRemovePassword,
  onChangePassword,
}: SettingsSecuritySectionProps) {
  const c = getSecurityCopy(language);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newHint, setNewHint] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // The lock stays one row; its form opens in place only when asked for.
  const [panel, setPanel] = useState<"setup" | "change" | "remove" | null>(
    null,
  );
  const feedbackRef = useRef<HTMLDivElement>(null);

  // Forms can be taller than the viewport: bring the result into view.
  useEffect(() => {
    if (error || success) {
      feedbackRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [error, success]);

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword.length < 4) {
      setError(c.tooShort);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(c.mismatch);
      return;
    }

    setLoading(true);
    try {
      const ok = await onSetupPassword(newPassword, newHint);
      if (ok) {
        setSuccess(c.setupDone);
        setNewPassword("");
        setConfirmPassword("");
        setNewHint("");
        setPanel(null);
      } else {
        setError(c.setupFailed);
      }
    } finally {
      setLoading(false);
    }
  }

  const toggle = (target: "setup" | "change" | "remove") => {
    setError(null);
    setSuccess(null);
    setPanel((open) => (open === target ? null : target));
  };
  const rowButton =
    "min-h-10 shrink-0 rounded-full border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors active:scale-[0.97]";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground md:text-[15px]">
            {c.title}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                hasPassword
                  ? "bg-success-soft text-success"
                  : "bg-surface-tertiary text-muted"
              }`}
            >
              {hasPassword ? c.statusActive : c.statusOff}
            </span>
          </h3>
          <p className="text-xs text-subtle md:text-[13px]">
            {hint ? fillCopy(c.hintPrefix, { hint }) : c.description}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {hasPassword ? (
            <>
              <button
                type="button"
                aria-expanded={panel === "change"}
                aria-controls="lock-panel"
                onClick={() => toggle("change")}
                className={rowButton}
              >
                {c.changeStart}
              </button>
              <button
                type="button"
                aria-expanded={panel === "remove"}
                aria-controls="lock-panel"
                onClick={() => toggle("remove")}
                className={`${rowButton} text-danger`}
              >
                {c.removeStart}
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-expanded={panel === "setup"}
              aria-controls="lock-panel"
              onClick={() => toggle("setup")}
              className={rowButton}
            >
              {c.setupStart}
            </button>
          )}
        </div>
      </div>

      <div
        ref={feedbackRef}
        role="status"
        aria-live="polite"
        className="empty:hidden"
      >
        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        {success && (
          <p className="flex items-start gap-2 rounded-xl bg-success-soft px-3.5 py-2.5 text-[13px] text-success">
            <CheckIcon className="mt-0.5 size-4 shrink-0" />
            {success}
          </p>
        )}
      </div>

      <div id="lock-panel" className="empty:hidden">
        {panel !== null && (
          <div className="flex flex-col gap-3 rounded-2xl bg-surface p-3 md:p-4">
            {!hasPassword && panel === "setup" && (
              <form
                onSubmit={handleSetup}
                className="flex flex-col gap-3 md:gap-4"
              >
                <h4 className="text-sm font-semibold text-foreground md:text-[15px]">
                  {c.setupTitle}
                </h4>
                <FormField label={c.passwordLabel} helper={c.passwordHelper}>
                  {(control) => (
                    <SecretInput
                      {...control}
                      value={newPassword}
                      onChange={setNewPassword}
                      showLabel={c.showSecret}
                      hideLabel={c.hideSecret}
                      autoComplete="new-password"
                    />
                  )}
                </FormField>
                <FormField label={c.confirmLabel}>
                  {(control) => (
                    <SecretInput
                      {...control}
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      showLabel={c.showSecret}
                      hideLabel={c.hideSecret}
                      autoComplete="new-password"
                    />
                  )}
                </FormField>
                <FormField label={c.hintLabel}>
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      value={newHint}
                      onChange={(e) => setNewHint(e.target.value)}
                      placeholder={c.hintPlaceholder}
                      className={FIELD_CLASS}
                    />
                  )}
                </FormField>
                <button
                  type="submit"
                  disabled={loading || !newPassword}
                  className="min-h-10 w-full rounded-full bg-foreground px-6 text-sm font-semibold text-background transition-opacity hover:opacity-90 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 md:ms-auto md:w-fit"
                >
                  {loading ? c.enabling : c.enable}
                </button>
              </form>
            )}
            {hasPassword && (panel === "change" || panel === "remove") && (
              <SecurityManageForm
                language={language}
                hint={hint}
                panel={panel}
                onClose={() => setPanel(null)}
                onRemovePassword={onRemovePassword}
                onChangePassword={onChangePassword}
                onFeedback={(err, succ) => {
                  setError(err);
                  setSuccess(succ);
                }}
              />
            )}
            <p className="flex items-start gap-2 text-xs text-subtle md:text-[13px]">
              <LockIcon className="mt-0.5 size-4 shrink-0" />
              {c.offlineNote}
            </p>
          </div>
        )}
      </div>

      <ToolLevelsSection language={language} />

      <ToolGrantsSection language={language} />
    </div>
  );
}
