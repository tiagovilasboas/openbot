"use client";

import { useCallback, useEffect, useState } from "react";
import type { Language } from "../../language/language.ts";
import type { IntegrationsStatus } from "../server/integrations-status.ts";
import { McpServerForm } from "./McpServerForm.tsx";
import { McpServerRow } from "./McpServerRow.tsx";
import {
  fetchIntegrationsStatus,
  listMcpServers,
  type McpServerConfig,
} from "./integrations-api.ts";
import { getIntegrationsCopy } from "./integrations-copy.ts";

type State =
  | { kind: "loading" }
  | { kind: "failed" }
  | {
      kind: "ready";
      status: IntegrationsStatus;
      configs: Map<string, McpServerConfig>;
    };

type FormMode =
  | { kind: "closed" }
  | { kind: "add" }
  | { kind: "edit"; config: McpServerConfig };

async function loadState(): Promise<State> {
  const [statusRes, listRes] = await Promise.all([
    fetchIntegrationsStatus(),
    listMcpServers(),
  ]);
  if (!statusRes.ok) return { kind: "failed" };
  const configs = new Map<string, McpServerConfig>();
  if (listRes.ok) {
    for (const s of listRes.data.servers) configs.set(s.name, s);
  }
  return { kind: "ready", status: statusRes.data, configs };
}

/** Configured and UI-managed MCP servers in Settings. */
export function IntegrationsSection({ language }: { language: Language }) {
  const c = getIntegrationsCopy(language);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [formMode, setFormMode] = useState<FormMode>({ kind: "closed" });

  const refresh = useCallback(async () => {
    setState({ kind: "loading" });
    setState(await loadState());
  }, []);

  useEffect(() => {
    let live = true;
    void loadState().then((next) => {
      if (live) setState(next);
    });
    const onFocus = () => {
      void loadState().then((next) => {
        if (live) setState(next);
      });
    };
    window.addEventListener("focus", onFocus);
    return () => {
      live = false;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return (
    <section aria-label={c.title} className="mt-4 flex flex-col gap-2 md:mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-foreground">{c.title}</h3>
        <div className="flex items-center gap-2">
          {formMode.kind === "closed" && (
            <button
              type="button"
              onClick={() => setFormMode({ kind: "add" })}
              className="min-h-11 rounded-full border border-border px-3 text-xs font-medium text-foreground hover:bg-surface"
            >
              {c.addServer}
            </button>
          )}
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={state.kind === "loading"}
            className="min-h-11 rounded-full px-3 text-xs font-medium text-muted hover:text-foreground disabled:opacity-50"
          >
            {c.refresh}
          </button>
        </div>
      </div>

      <p className="text-xs text-muted md:text-[13px]">{c.note}</p>

      {formMode.kind !== "closed" && (
        <McpServerForm
          key={formMode.kind === "edit" ? formMode.config.name : "new"}
          copy={c}
          initial={formMode.kind === "edit" ? formMode.config : undefined}
          onCancel={() => setFormMode({ kind: "closed" })}
          onSaved={() => {
            setFormMode({ kind: "closed" });
            void refresh();
          }}
        />
      )}

      {state.kind === "loading" && (
        <p className="text-xs text-subtle">{c.loading}</p>
      )}
      {state.kind === "failed" && (
        <p role="alert" className="text-xs text-danger">
          {c.failed}
        </p>
      )}
      {state.kind === "ready" && (
        <div className="flex flex-col divide-y divide-border rounded-xl border border-border px-3">
          <div className="py-2">
            <p className="text-[13px] font-medium text-foreground">
              {c.mcpTitle}
            </p>
            {state.status.mcp.configError && (
              <p role="alert" className="text-xs text-danger">
                {c.mcpConfigError(state.status.mcp.configError)}
              </p>
            )}
            {!state.status.mcp.configError &&
              state.status.mcp.servers.length === 0 && (
                <p className="text-xs text-subtle">{c.mcpNone}</p>
              )}
            <div className="divide-y divide-border">
              {state.status.mcp.servers.map((server) => (
                <McpServerRow
                  key={server.name}
                  server={server}
                  config={state.configs.get(server.name)}
                  copy={c}
                  onEdit={(config) => setFormMode({ kind: "edit", config })}
                  onChanged={() => void refresh()}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
