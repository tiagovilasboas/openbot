"use client";

import { useState } from "react";
import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { putSavedKey } from "@/features/key-vault/saved-keys-api.ts";
import { refreshSavedKeys } from "@/features/key-vault/saved-keys-store.ts";
import { ConnectionTest } from "@/features/model/ConnectionTest.tsx";
import {
  clearStoredModelConfig,
  type ClientModelConfig,
} from "@/features/model/model-config.ts";
import { fillCopy } from "@/features/model/settings-copy.ts";
import { testModelConnection } from "@/features/model/test-model-connection.ts";
import { ChevronLeftIcon } from "@/shared/ui/FieldIcons.tsx";
import { FIELD_CLASS, FormField } from "@/shared/ui/FormField.tsx";
import { SecretInput } from "@/shared/ui/SecretInput.tsx";
import {
  normalizeEndpointUrl,
  removeCustomEndpoint,
  type CustomEndpoint,
} from "../custom-endpoints/custom-endpoints-api.ts";
import {
  refreshCustomEndpoints,
  setCustomEndpointEnabled,
} from "../custom-endpoints/custom-endpoints-store.ts";
import { getConnectionsCopy } from "./connections-copy.ts";
import { describeKeyFailure } from "./describe-key-failure.ts";

interface CustomEndpointDetailProps {
  endpoint: CustomEndpoint;
  language: ChatLanguage;
  hasSavedKey: boolean;
  isOff: boolean;
  activeConfig: ClientModelConfig | null;
  showSecretLabel: string;
  hideSecretLabel: string;
  onBack: () => void;
}

function originOf(baseUrl: string): string | null {
  try {
    return new URL(baseUrl).origin;
  } catch {
    return null;
  }
}

/** Detail view for a saved OpenAI-compatible endpoint: test, key, toggle, delete. */
export function CustomEndpointDetail({
  endpoint,
  language,
  hasSavedKey,
  isOff,
  activeConfig,
  showSecretLabel,
  hideSecretLabel,
  onBack,
}: CustomEndpointDetailProps) {
  const c = getConnectionsCopy(language);
  const [apiKey, setApiKey] = useState("");
  const [testModel, setTestModel] = useState(endpoint.defaultModel ?? "");
  const [isTesting, setIsTesting] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const on = !isOff;

  async function handleTest() {
    const model = testModel.trim();
    if (!model) {
      setResult({ ok: false, message: c.endpointNoModelToTest });
      return;
    }
    setIsTesting(true);
    setResult(null);
    const trimmedKey = apiKey.trim();
    const outcome = await testModelConnection({
      provider: "router",
      baseUrl: endpoint.baseUrl,
      model,
      ...(trimmedKey ? { apiKey: trimmedKey } : {}),
    });
    setIsTesting(false);
    if (!outcome.ok) {
      setResult({
        ok: false,
        message: fillCopy(c.rejected, {
          reason: describeKeyFailure("router", outcome, language),
        }),
      });
      return;
    }
    setResult({ ok: true, message: c.connectedOk });
  }

  async function handleSaveKey() {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setResult({ ok: false, message: c.emptyKey });
      return;
    }
    const origin = originOf(endpoint.baseUrl);
    if (!origin) {
      setResult({ ok: false, message: c.endpointInvalidUrl });
      return;
    }
    setIsSavingKey(true);
    setResult(null);
    const saved = await putSavedKey({
      provider: "router",
      origin,
      key: trimmedKey,
    });
    setIsSavingKey(false);
    if (!saved) {
      setResult({ ok: false, message: c.saveFailed });
      return;
    }
    setApiKey("");
    await refreshSavedKeys();
    setResult({ ok: true, message: c.endpointKeySaved });
  }

  async function handleDelete() {
    setIsDeleting(true);
    const removed = await removeCustomEndpoint(endpoint.id);
    setIsDeleting(false);
    if (!removed) {
      setResult({
        ok: false,
        message: fillCopy(c.endpointDeleteFailed, { name: endpoint.name }),
      });
      return;
    }
    if (
      activeConfig?.provider === "router" &&
      normalizeEndpointUrl(activeConfig.baseUrl) ===
        normalizeEndpointUrl(endpoint.baseUrl)
    ) {
      clearStoredModelConfig();
    }
    setCustomEndpointEnabled(endpoint.id, true);
    await refreshCustomEndpoints();
    await refreshSavedKeys();
    onBack();
  }

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <button
        type="button"
        onClick={onBack}
        className="-ml-2 -mt-1 flex min-h-11 w-fit items-center gap-1 rounded-full px-2 text-sm font-medium text-muted transition-colors hover:text-foreground"
      >
        <ChevronLeftIcon className="size-4" />
        {c.back}
      </button>

      <header className="flex flex-col gap-0.5 md:gap-1">
        <h3 className="text-base font-semibold text-foreground md:text-lg">
          {endpoint.name}
        </h3>
        <p className="truncate font-mono text-xs text-subtle md:text-[13px]">
          {endpoint.baseUrl}
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <dl className="flex flex-col gap-1 rounded-xl bg-surface px-3 py-2 text-xs md:px-3.5 md:py-2.5 md:text-[13px]">
          {endpoint.defaultModel && (
            <div className="flex justify-between gap-3">
              <dt className="text-subtle">{c.modelsLabel}</dt>
              <dd className="min-w-0 truncate font-mono text-foreground">
                {endpoint.defaultModel}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="text-subtle">{c.keyStatusLabel}</dt>
            <dd className="text-foreground">
              {hasSavedKey ? c.keyStatusSaved : c.keyStatusMissing}
            </dd>
          </div>
        </dl>

        <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-surface px-3 py-1.5 md:min-h-14 md:px-3.5 md:py-2">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">
              {fillCopy(c.switchLabel, { name: endpoint.name })}
            </span>
            <span className="block text-xs text-muted md:text-[13px]">
              {fillCopy(c.switchHint, { name: endpoint.name })}
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={fillCopy(c.switchLabel, { name: endpoint.name })}
            onClick={() => setCustomEndpointEnabled(endpoint.id, !on)}
            className={`relative min-h-11 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-foreground" : "bg-border"}`}
          >
            <span
              className={`absolute top-2.5 left-0.5 size-6 rounded-full bg-background transition-transform ${on ? "translate-x-5" : ""}`}
            />
          </button>
        </div>
      </section>

      <FormField label={c.endpointTestModelLabel}>
        {(control) => (
          <input
            {...control}
            value={testModel}
            onChange={(e) => {
              setTestModel(e.target.value);
              setResult(null);
            }}
            placeholder={c.endpointDefaultModelPlaceholder}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${FIELD_CLASS} font-mono`}
          />
        )}
      </FormField>

      <FormField
        label={c.endpointApiKeyLabel}
        helper={hasSavedKey ? c.keySaved : c.storedHere}
      >
        {(control) => (
          <SecretInput
            {...control}
            value={apiKey}
            onChange={(value) => {
              setApiKey(value);
              setResult(null);
            }}
            placeholder="sk-..."
            showLabel={showSecretLabel}
            hideLabel={hideSecretLabel}
          />
        )}
      </FormField>

      <ConnectionTest
        label={c.endpointTestAction}
        loadingLabel={c.testing}
        isTesting={isTesting}
        result={result}
        onTest={() => void handleTest()}
      />

      {apiKey.trim().length > 0 && (
        <button
          type="button"
          disabled={isSavingKey}
          onClick={() => void handleSaveKey()}
          className="min-h-11 w-full rounded-full border border-border px-5 text-sm font-medium text-foreground transition-colors hover:bg-surface-secondary active:scale-[0.97] disabled:opacity-50"
        >
          {isSavingKey ? c.endpointSaving : c.endpointSaveKeyAction}
        </button>
      )}

      <button
        type="button"
        disabled={isDeleting}
        onClick={() => void handleDelete()}
        className="min-h-11 w-full rounded-full px-5 text-sm font-medium text-danger transition-colors hover:bg-danger-soft active:scale-[0.97] disabled:opacity-50"
      >
        {c.endpointDelete}
      </button>
    </div>
  );
}
