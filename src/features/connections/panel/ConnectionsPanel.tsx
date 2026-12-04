"use client";

import { useState } from "react";
import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { useGitHubToken } from "@/features/github/use-github-token.ts";
import { useModelConfig } from "@/features/model/use-model-config.ts";
import { hasSavedKeyFor } from "@/features/key-vault/saved-keys-api.ts";
import { useSavedKeys } from "@/features/key-vault/use-saved-keys.ts";
import type { ConnectionId } from "../core/index.ts";
import { normalizeEndpointUrl } from "../custom-endpoints/custom-endpoints-api.ts";
import {
  useCustomEndpoints,
  useOffCustomEndpoints,
} from "../custom-endpoints/custom-endpoints-store.ts";
import {
  CONNECTIONS,
  findConnection,
  type ConnectionGroup,
} from "./connection-catalog.ts";
import { AddCustomEndpointForm } from "./AddCustomEndpointForm.tsx";
import { ConnectNotice } from "./ConnectNotice.tsx";
import { ConnectionDetail } from "./ConnectionDetail.tsx";
import { ConnectionRow } from "./ConnectionRow.tsx";
import { CustomEndpointDetail } from "./CustomEndpointDetail.tsx";
import { getConnectionsCopy } from "./connections-copy.ts";
import { useOffProviders } from "../switch/provider-switch-store.ts";
import { describeProviderState } from "../switch/provider-switch.ts";

interface ConnectionsPanelProps {
  language: ChatLanguage;
  showSecretLabel: string;
  hideSecretLabel: string;
}

const GROUPS: readonly ConnectionGroup[] = ["models", "tools"];

/** A short list of services with their status; a tap opens just that one. */
export function ConnectionsPanel({
  language,
  showSecretLabel,
  hideSecretLabel,
}: ConnectionsPanelProps) {
  const c = getConnectionsCopy(language);
  const { keys, keyList, oauthSessions } = useSavedKeys();
  const { endpoints: customEndpoints } = useCustomEndpoints();
  const offCustomEndpoints = useOffCustomEndpoints();
  const gitHubToken = useGitHubToken();
  const activeConfig = useModelConfig();
  const offProviders = useOffProviders();
  const [openId, setOpenId] = useState<ConnectionId | null>(null);
  const [openCustomId, setOpenCustomId] = useState<string | null>(null);
  const chatgptSession = oauthSessions.chatgpt;
  const openCustomEndpoint = openCustomId
    ? (customEndpoints.find((item) => item.id === openCustomId) ?? null)
    : null;

  function hasEndpointKey(baseUrl: string): boolean {
    try {
      return hasSavedKeyFor(keyList, "router", new URL(baseUrl).origin);
    } catch {
      return false;
    }
  }

  function isSaved(id: ConnectionId): boolean {
    if (id === "github") return Boolean(gitHubToken);
    if (id === "chatgpt") return Boolean(chatgptSession);
    return Boolean(keys[id]);
  }

  const body = openCustomEndpoint ? (
    <CustomEndpointDetail
      key={openCustomEndpoint.id}
      endpoint={openCustomEndpoint}
      language={language}
      hasSavedKey={hasEndpointKey(openCustomEndpoint.baseUrl)}
      isOff={offCustomEndpoints.includes(openCustomEndpoint.id)}
      activeConfig={activeConfig}
      showSecretLabel={showSecretLabel}
      hideSecretLabel={hideSecretLabel}
      onBack={() => setOpenCustomId(null)}
    />
  ) : openId ? (
    <ConnectionDetail
      key={openId}
      entry={findConnection(openId)}
      language={language}
      savedToken={openId === "github" ? gitHubToken : null}
      isSaved={isSaved(openId)}
      providerPage={{
        isOff: offProviders.includes(openId),
        activeConfig,
        ...(openId === "chatgpt"
          ? {
              accountLabel: chatgptSession?.accountLabel ?? null,
              needsReauth: Boolean(chatgptSession?.needsReauth),
            }
          : {}),
      }}
      showSecretLabel={showSecretLabel}
      hideSecretLabel={hideSecretLabel}
      onBack={() => setOpenId(null)}
    />
  ) : (
    <div className="flex flex-col gap-2.5 md:gap-3">
      {GROUPS.map((group) => (
        <section key={group} className="flex flex-col gap-1.5">
          <h3 className="text-xs font-medium text-subtle md:text-[13px]">
            {group === "models" ? c.groupModels : c.groupTools}
          </h3>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
            {CONNECTIONS.filter((entry) => entry.group === group).map(
              (entry) => {
                const accountLabel =
                  entry.id === "chatgpt" ? chatgptSession?.accountLabel : null;
                const needsReauth =
                  entry.id === "chatgpt" &&
                  Boolean(chatgptSession?.needsReauth);
                const description = accountLabel
                  ? `${c.descriptions[entry.id]} · ${accountLabel}`
                  : c.descriptions[entry.id];
                return (
                  <ConnectionRow
                    key={entry.id}
                    name={entry.name}
                    description={description}
                    state={describeProviderState({
                      isSaved: isSaved(entry.id),
                      isInUse: activeConfig?.provider === entry.id,
                      isOff: offProviders.includes(entry.id),
                      needsReauth,
                    })}
                    labels={{
                      notConfigured: c.connect,
                      connected: c.connected,
                      inUse: c.stateInUse,
                      off: c.stateOff,
                      needsReauth: c.stateNeedsReauth,
                    }}
                    onOpen={() => setOpenId(entry.id)}
                  />
                );
              },
            )}
            {group === "models" &&
              customEndpoints.map((endpoint) => {
                const isInUse =
                  activeConfig?.provider === "router" &&
                  normalizeEndpointUrl(activeConfig.baseUrl) ===
                    normalizeEndpointUrl(endpoint.baseUrl);
                const description = endpoint.defaultModel
                  ? `${endpoint.baseUrl} · ${endpoint.defaultModel}`
                  : endpoint.baseUrl;
                return (
                  <ConnectionRow
                    key={endpoint.id}
                    name={endpoint.name}
                    description={description}
                    state={describeProviderState({
                      isSaved: true,
                      isInUse,
                      isOff: offCustomEndpoints.includes(endpoint.id),
                    })}
                    labels={{
                      notConfigured: c.connect,
                      connected: c.connected,
                      inUse: c.stateInUse,
                      off: c.stateOff,
                      needsReauth: c.stateNeedsReauth,
                    }}
                    onOpen={() => setOpenCustomId(endpoint.id)}
                  />
                );
              })}
          </ul>
          {group === "models" && (
            <AddCustomEndpointForm
              language={language}
              showSecretLabel={showSecretLabel}
              hideSecretLabel={hideSecretLabel}
            />
          )}
        </section>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-2.5 md:gap-3">
      <ConnectNotice language={language} />
      {body}
    </div>
  );
}
