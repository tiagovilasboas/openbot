"use client";

import { useState } from "react";
import type { McpServerStatus } from "../server/integrations-status.ts";
import {
  deleteMcpServer,
  startMcpOAuth,
  testMcpServer,
  updateMcpServer,
  type McpServerConfig,
} from "./integrations-api.ts";
import type { IntegrationsCopy } from "./integrations-copy.ts";

interface McpServerRowProps {
  server: McpServerStatus;
  config?: McpServerConfig;
  copy: IntegrationsCopy;
  onEdit: (config: McpServerConfig) => void;
  onChanged: () => void;
}

const ACTION_BTN =
  "min-h-11 rounded-full border border-border px-3 text-xs font-medium text-foreground hover:bg-surface disabled:opacity-50";

export function McpServerRow({
  server,
  config,
  copy,
  onEdit,
  onChanged,
}: McpServerRowProps) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const isUi = server.source === "ui";

  async function handleTest() {
    if (!config?.url) return;
    setBusy(true);
    setNote(null);
    const res = await testMcpServer({
      url: config.url,
      allowPrivate: config.allowPrivate,
    });
    setBusy(false);
    if (!res.ok) {
      setNote({ ok: false, text: copy.testFailed(res.error) });
      return;
    }
    setNote(
      res.data.ok
        ? { ok: true, text: copy.testOk(res.data.tools) }
        : { ok: false, text: copy.testFailed(res.data.code) },
    );
  }

  async function handleToggle() {
    setBusy(true);
    setNote(null);
    const res = await updateMcpServer(server.name, {
      enabled: !server.enabled,
    });
    setBusy(false);
    if (!res.ok) {
      setNote({ ok: false, text: copy.actionFailed(res.error) });
      return;
    }
    onChanged();
  }

  async function handleOAuth() {
    setBusy(true);
    setNote(null);
    const res = await startMcpOAuth(server.name);
    setBusy(false);
    if (!res.ok) {
      setNote({ ok: false, text: copy.actionFailed(res.error) });
      return;
    }
    window.open(res.data.authorizeUrl, "_blank", "noopener,noreferrer");
  }

  async function handleDelete() {
    setBusy(true);
    setNote(null);
    const res = await deleteMcpServer(server.name);
    setBusy(false);
    if (!res.ok) {
      setNote({ ok: false, text: copy.actionFailed(res.error) });
      return;
    }
    onChanged();
  }

  const statusText = !server.enabled
    ? copy.mcpDisabled
    : server.result.ok
      ? copy.mcpTools(server.result.tools)
      : copy.mcpError(server.result.code);

  const statusTone = !server.enabled
    ? "text-subtle"
    : server.result.ok
      ? "text-muted"
      : "text-danger";

  return (
    <div className="flex flex-col gap-2 py-2.5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-foreground">
            {server.name}
          </span>
          <span className="truncate text-xs text-subtle">{server.host}</span>
          {!isUi && (
            <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted">
              {copy.envBadge}
            </span>
          )}
        </div>
        <span className={`shrink-0 text-xs ${statusTone}`}>{statusText}</span>
      </div>

      {server.authMode === "oauth" && server.needsReauth && (
        <p role="status" className="text-xs font-medium text-warning">
          {copy.needsReauthWarning}
        </p>
      )}

      {note && (
        <p
          role="status"
          className={`text-xs ${note.ok ? "text-muted" : "text-danger"}`}
        >
          {note.text}
        </p>
      )}

      {isUi && (
        <div className="flex flex-wrap items-center gap-2">
          {config?.url && (
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={busy}
              className={ACTION_BTN}
            >
              {copy.testConnection}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleToggle()}
            disabled={busy}
            className={ACTION_BTN}
          >
            {server.enabled ? copy.disable : copy.enable}
          </button>
          {server.authMode === "oauth" && (
            <button
              type="button"
              onClick={() => void handleOAuth()}
              disabled={busy}
              className={ACTION_BTN}
            >
              {server.needsReauth ? copy.reconnectOAuth : copy.connectOAuth}
            </button>
          )}
          {config && (
            <button
              type="button"
              onClick={() => onEdit(config)}
              disabled={busy}
              className={ACTION_BTN}
            >
              {copy.edit}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={busy}
            className="min-h-11 rounded-full border border-border px-3 text-xs font-medium text-danger hover:bg-surface disabled:opacity-50"
          >
            {copy.remove}
          </button>
        </div>
      )}
    </div>
  );
}
