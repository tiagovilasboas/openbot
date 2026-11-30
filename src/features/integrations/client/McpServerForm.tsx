"use client";

import { useState, type FormEvent } from "react";
import { FIELD_CLASS, FormField } from "@/shared/ui/FormField.tsx";
import { SecretInput } from "@/shared/ui/SecretInput.tsx";
import {
  MCP_AUTH_MODES,
  MCP_NAME_RE,
  type McpAuthMode,
} from "../../mcp/mcp-types.ts";
import {
  testMcpServer,
  updateMcpServer,
  upsertMcpServer,
  type McpServerConfig,
} from "./integrations-api.ts";
import type { IntegrationsCopy } from "./integrations-copy.ts";

interface McpServerFormProps {
  copy: IntegrationsCopy;
  initial?: McpServerConfig;
  onCancel: () => void;
  onSaved: () => void;
}

export function McpServerForm({
  copy,
  initial,
  onCancel,
  onSaved,
}: McpServerFormProps) {
  const isEdit = Boolean(initial);
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [allowPrivate, setAllowPrivate] = useState(
    initial?.allowPrivate ?? false,
  );
  const [authMode, setAuthMode] = useState<McpAuthMode>(
    initial?.authMode ?? "none",
  );
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testNote, setTestNote] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  async function handleTest() {
    setTesting(true);
    setTestNote(null);
    setError(null);
    const res = await testMcpServer({
      url: url.trim(),
      allowPrivate,
      token: authMode === "bearer" && token.trim() ? token.trim() : undefined,
    });
    setTesting(false);
    if (!res.ok) {
      setTestNote({ ok: false, text: copy.testFailed(res.error) });
      return;
    }
    setTestNote(
      res.data.ok
        ? { ok: true, text: copy.testOk(res.data.tools) }
        : { ok: false, text: copy.testFailed(res.data.code) },
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!isEdit && !MCP_NAME_RE.test(trimmedName)) {
      setError(copy.nameInvalid);
      return;
    }
    setSaving(true);
    const trimmedToken = token.trim();
    const res = isEdit
      ? await updateMcpServer(initial!.name, {
          url: url.trim(),
          allowPrivate,
          authMode,
          ...(authMode === "bearer" && trimmedToken
            ? { token: trimmedToken }
            : {}),
        })
      : await upsertMcpServer({
          name: trimmedName,
          url: url.trim(),
          allowPrivate,
          authMode,
          ...(authMode === "bearer" && trimmedToken
            ? { token: trimmedToken }
            : {}),
        });
    setSaving(false);
    if (!res.ok) {
      setError(copy.actionFailed(res.error));
      return;
    }
    onSaved();
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface/60 p-3"
    >
      <p className="text-sm font-semibold text-foreground">
        {isEdit ? copy.editServer : copy.addServer}
      </p>

      <FormField label={copy.nameLabel} helper={copy.nameHelper}>
        {(control) => (
          <input
            {...control}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isEdit || saving}
            required
            pattern="[a-z0-9_-]{1,24}"
            autoCapitalize="none"
            spellCheck={false}
            className={`${FIELD_CLASS} min-h-11`}
          />
        )}
      </FormField>

      <FormField label={copy.urlLabel}>
        {(control) => (
          <input
            {...control}
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={copy.urlPlaceholder}
            disabled={saving}
            required
            autoCapitalize="none"
            spellCheck={false}
            className={`${FIELD_CLASS} min-h-11`}
          />
        )}
      </FormField>

      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-foreground">
        <input
          type="checkbox"
          checked={allowPrivate}
          onChange={(e) => setAllowPrivate(e.target.checked)}
          disabled={saving}
          className="size-4 accent-accent"
        />
        <span>{copy.allowPrivateLabel}</span>
      </label>

      <FormField label={copy.authModeLabel}>
        {(control) => (
          <select
            {...control}
            value={authMode}
            onChange={(e) => setAuthMode(e.target.value as McpAuthMode)}
            disabled={saving}
            className={`${FIELD_CLASS} min-h-11`}
          >
            {MCP_AUTH_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {copy.authModes[mode]}
              </option>
            ))}
          </select>
        )}
      </FormField>

      {authMode === "bearer" && (
        <FormField label={copy.tokenLabel}>
          {(control) => (
            <SecretInput
              {...control}
              value={token}
              onChange={setToken}
              showLabel={copy.showSecret}
              hideLabel={copy.hideSecret}
              placeholder={
                isEdit && initial?.hasToken
                  ? copy.tokenKeepPlaceholder
                  : copy.tokenPlaceholder
              }
            />
          )}
        </FormField>
      )}

      {testNote && (
        <p
          role="status"
          className={`text-xs ${testNote.ok ? "text-muted" : "text-danger"}`}
        >
          {testNote.text}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing || saving || !url.trim()}
          className="min-h-11 rounded-full border border-border px-4 text-xs font-medium text-foreground hover:bg-surface disabled:opacity-50"
        >
          {testing ? copy.testing : copy.testConnection}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-11 rounded-full px-4 text-xs font-medium text-muted hover:text-foreground disabled:opacity-50"
        >
          {copy.cancel}
        </button>
        <button
          type="submit"
          disabled={saving || testing}
          className="min-h-11 rounded-full bg-accent px-4 text-xs font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
        >
          {saving ? copy.saving : copy.save}
        </button>
      </div>
    </form>
  );
}
