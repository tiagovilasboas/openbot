"use client";

import { useState } from "react";
import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { refreshSavedKeys } from "@/features/key-vault/saved-keys-store.ts";
import { Disclosure } from "@/shared/ui/Disclosure.tsx";
import { FIELD_CLASS, FormField } from "@/shared/ui/FormField.tsx";
import { SecretInput } from "@/shared/ui/SecretInput.tsx";
import { createCustomEndpoint } from "../custom-endpoints/custom-endpoints-api.ts";
import { refreshCustomEndpoints } from "../custom-endpoints/custom-endpoints-store.ts";
import { getConnectionsCopy } from "./connections-copy.ts";

interface AddCustomEndpointFormProps {
  language: ChatLanguage;
  showSecretLabel: string;
  hideSecretLabel: string;
}

function mapEndpointError(
  code: string,
  c: ReturnType<typeof getConnectionsCopy>,
): string {
  if (code === "invalid_name") return c.endpointInvalidName;
  if (code === "invalid_base_url") return c.endpointInvalidUrl;
  if (code === "invalid_default_model") return c.endpointInvalidModel;
  return c.endpointSaveFailed;
}

/** Collapsible form to add a named OpenAI-compatible endpoint. */
export function AddCustomEndpointForm({
  language,
  showSecretLabel,
  hideSecretLabel,
}: AddCustomEndpointFormProps) {
  const c = getConnectionsCopy(language);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [defaultModel, setDefaultModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(c.endpointInvalidName);
      return;
    }
    if (!baseUrl.trim()) {
      setError(c.endpointInvalidUrl);
      return;
    }
    setIsSaving(true);
    setError(null);
    const trimmedKey = apiKey.trim();
    const outcome = await createCustomEndpoint({
      name: name.trim(),
      baseUrl: baseUrl.trim(),
      defaultModel: defaultModel.trim() || null,
      ...(trimmedKey ? { apiKey: trimmedKey } : {}),
    });
    setIsSaving(false);
    if (!outcome.ok) {
      setError(mapEndpointError(outcome.error, c));
      return;
    }
    setName("");
    setBaseUrl("");
    setDefaultModel("");
    setApiKey("");
    await refreshCustomEndpoints();
    if (trimmedKey) await refreshSavedKeys();
  }

  return (
    <Disclosure summary={c.addEndpointTitle}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3 md:p-4"
      >
        <FormField label={c.endpointNameLabel}>
          {(control) => (
            <input
              {...control}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder={c.endpointNamePlaceholder}
              className={FIELD_CLASS}
            />
          )}
        </FormField>

        <FormField label={c.endpointBaseUrlLabel}>
          {(control) => (
            <input
              {...control}
              value={baseUrl}
              inputMode="url"
              onChange={(e) => {
                setBaseUrl(e.target.value);
                setError(null);
              }}
              placeholder={c.endpointBaseUrlPlaceholder}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={`${FIELD_CLASS} font-mono`}
            />
          )}
        </FormField>

        <FormField label={c.endpointDefaultModelLabel}>
          {(control) => (
            <input
              {...control}
              value={defaultModel}
              onChange={(e) => {
                setDefaultModel(e.target.value);
                setError(null);
              }}
              placeholder={c.endpointDefaultModelPlaceholder}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={`${FIELD_CLASS} font-mono`}
            />
          )}
        </FormField>

        <FormField label={c.endpointApiKeyLabel} helper={c.storedHere}>
          {(control) => (
            <SecretInput
              {...control}
              value={apiKey}
              onChange={(value) => {
                setApiKey(value);
                setError(null);
              }}
              placeholder="sk-..."
              showLabel={showSecretLabel}
              hideLabel={hideSecretLabel}
            />
          )}
        </FormField>

        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isSaving}
          className="min-h-11 w-full rounded-full bg-foreground px-5 text-sm font-semibold text-background transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          {isSaving ? c.endpointSaving : c.endpointAddAction}
        </button>
      </form>
    </Disclosure>
  );
}
