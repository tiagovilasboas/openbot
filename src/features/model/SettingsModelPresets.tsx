"use client";

import type { Language } from "../language/language.ts";
import type { chatCopy } from "@/features/chat/chat-copy.ts";
import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { isOpenRouterUrl } from "@/features/connections/copy.ts";
import {
  normalizeEndpointUrl,
  useCustomEndpoints,
  useOffCustomEndpoints,
} from "@/features/connections/index.ts";
import type { ModelProviderType } from "./model-config.ts";
import {
  ConnectionSelect,
  type ConnectionOption,
} from "./ConnectionSelect.tsx";
import { OpenRouterAccess } from "./OpenRouterAccess.tsx";
import { PresetRow } from "./PresetRow.tsx";
import { fillCopy, getSettingsCopy } from "./settings-copy.ts";
import { useFreeModels } from "./use-free-models.ts";
import { useLocalServers } from "./use-local-servers.ts";

const OPENROUTER_ID = "openrouter";
const NINE_ROUTER_ID = "9router";

export interface SettingsModelPresetsProps {
  provider: ModelProviderType;
  language: ChatLanguage;
  content: (typeof chatCopy)[Language];
  routerUrl: string;
  localUrl: string;
  localModel: string;
  onSelectRouterPreset: (url: string, model?: string) => void;
  onSelectLocalPreset: (url: string, model: string) => void;
  /** An OpenAI-compatible local server (LM Studio) is used as the router. */
  onSelectLocalRouter: (url: string, model: string) => void;
}

export function SettingsModelPresets({
  provider,
  language,
  content,
  routerUrl,
  localUrl,
  localModel,
  onSelectRouterPreset,
  onSelectLocalPreset,
  onSelectLocalRouter,
}: SettingsModelPresetsProps) {
  const s = getSettingsCopy(language);
  const { liveFreeModels, hasLoadedLive, isAccountList } = useFreeModels(
    provider === "router" && isOpenRouterUrl(routerUrl),
  );

  const localScan = useLocalServers(provider === "local");
  const { endpoints: customEndpoints } = useCustomEndpoints();
  const offCustomEndpoints = useOffCustomEndpoints();

  if (provider === "router") {
    const isOpenRouter = isOpenRouterUrl(routerUrl);
    const is9Router =
      routerUrl.includes(":3000") || routerUrl.includes(":20128");
    const enabledCustomEndpoints = customEndpoints.filter(
      (endpoint) => !offCustomEndpoints.includes(endpoint.id),
    );
    const normalizedRouterUrl = normalizeEndpointUrl(routerUrl);

    const options: ConnectionOption[] = [
      {
        id: OPENROUTER_ID,
        name: s.presetOpenRouterName,
        description: s.presetOpenRouterDesc,
        badge: s.badgeFree,
      },
      {
        id: NINE_ROUTER_ID,
        name: s.preset9RouterName,
        description: s.preset9RouterDesc,
        badge: s.badgeLocal,
      },
      ...enabledCustomEndpoints.map((endpoint) => ({
        id: endpoint.id,
        name: endpoint.name,
        description: endpoint.defaultModel
          ? `${endpoint.baseUrl} · ${endpoint.defaultModel}`
          : endpoint.baseUrl,
        badge: s.badgeCustom,
      })),
    ];
    const custom = enabledCustomEndpoints.find(
      (endpoint) =>
        normalizedRouterUrl === normalizeEndpointUrl(endpoint.baseUrl),
    );
    const selectedId = isOpenRouter
      ? OPENROUTER_ID
      : is9Router
        ? NINE_ROUTER_ID
        : (custom?.id ?? null);

    function choose(id: string) {
      if (id === OPENROUTER_ID) {
        onSelectRouterPreset("https://openrouter.ai/api/v1", "openrouter/free");
      } else if (id === NINE_ROUTER_ID) {
        onSelectRouterPreset("http://localhost:3000/v1", "o3-mini");
      } else {
        const endpoint = enabledCustomEndpoints.find((e) => e.id === id);
        if (endpoint) {
          onSelectRouterPreset(
            endpoint.baseUrl,
            endpoint.defaultModel ?? undefined,
          );
        }
      }
    }

    const summary = (
      <>
        <span aria-hidden="true" className="text-subtle">
          ·
        </span>
        <span role="status" className="tabular-nums text-muted">
          {hasLoadedLive
            ? fillCopy(isAccountList ? s.freeModelsAccount : s.freeModelsLive, {
                count: liveFreeModels.length,
              })
            : s.freeModelsLoading}
        </span>
        <span aria-hidden="true" className="text-subtle">
          ·
        </span>
        <a
          href="https://openrouter.ai/models?variant=free"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-6 items-center text-bot-accent underline underline-offset-2"
        >
          {s.allModels}
        </a>
      </>
    );

    return (
      <div className="flex flex-col gap-2">
        <ConnectionSelect
          label={content.presetsLabel}
          placeholder={s.presetCustomPlaceholder}
          options={options}
          selectedId={selectedId}
          onSelect={choose}
        />
        {isOpenRouter && (
          <OpenRouterAccess
            language={language}
            content={content}
            summary={summary}
          />
        )}
      </div>
    );
  }

  if (provider === "local") {
    const isOllama =
      localUrl.includes(":11434") && localModel.includes("llama");

    return (
      <div
        role="radiogroup"
        aria-label={content.presetsLabel}
        className="flex flex-col gap-1"
      >
        <PresetRow
          name={s.presetOllamaName}
          description={s.presetOllamaDesc}
          badge={s.badgeLocal}
          selected={isOllama}
          onSelect={() =>
            onSelectLocalPreset("http://localhost:11434", "llama3.2")
          }
        />
        {localScan.servers.map((server) => {
          const model = server.models[0] ?? "";
          const isOllamaServer = server.id === "ollama";
          return (
            <PresetRow
              key={server.id}
              name={isOllamaServer ? s.localFoundOllama : s.presetLmStudioName}
              description={fillCopy(s.localFoundDesc, {
                count: server.models.length,
              })}
              badge={s.badgeLocal}
              selected={isOllamaServer && localUrl.includes(server.baseUrl)}
              onSelect={() =>
                isOllamaServer
                  ? onSelectLocalPreset(server.baseUrl, model)
                  : onSelectLocalRouter(`${server.baseUrl}/v1`, model)
              }
            />
          );
        })}
        <p role="status" className="text-xs text-subtle md:text-[13px]">
          {localScan.scanning
            ? s.localScanning
            : localScan.scanned && localScan.servers.length === 0
              ? s.localNoneFound
              : ""}
        </p>
        {localScan.errors.map((r) => (
          <p key={r.id} role="status" className="text-[13px] text-subtle">
            {fillCopy(s.localScanError, { host: r.host })}
          </p>
        ))}
        <button
          type="button"
          onClick={localScan.rescan}
          disabled={localScan.scanning}
          className="min-h-10 self-start rounded-xl px-3 text-sm font-medium text-foreground bg-surface hover:bg-surface-secondary disabled:opacity-50"
        >
          {s.localScanAction}
        </button>
      </div>
    );
  }

  return null;
}
