import { checkBaseUrl, type HostResolver } from "../../model/base-url-guard.ts";

export const MAX_ENDPOINT_NAME_LENGTH = 48;
export const MAX_DEFAULT_MODEL_LENGTH = 200;
export const MAX_ENDPOINT_ID_LENGTH = 128;

export type EndpointErrorCode =
  "invalid_id" | "invalid_name" | "invalid_base_url" | "invalid_default_model";

export type EndpointValidationResult<T> =
  { ok: true; value: T } | { ok: false; code: EndpointErrorCode };

export function validateEndpointName(
  value: unknown,
): EndpointValidationResult<string> {
  if (typeof value !== "string") return { ok: false, code: "invalid_name" };
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_ENDPOINT_NAME_LENGTH) {
    return { ok: false, code: "invalid_name" };
  }
  return { ok: true, value: trimmed };
}

export function validateDefaultModel(
  value: unknown,
): EndpointValidationResult<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") {
    return { ok: false, code: "invalid_default_model" };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > MAX_DEFAULT_MODEL_LENGTH) {
    return { ok: false, code: "invalid_default_model" };
  }
  return { ok: true, value: trimmed };
}

export function validateEndpointId(
  value: unknown,
): EndpointValidationResult<string> {
  if (typeof value !== "string") return { ok: false, code: "invalid_id" };
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_ENDPOINT_ID_LENGTH) {
    return { ok: false, code: "invalid_id" };
  }
  return { ok: true, value: trimmed };
}

export async function validateEndpointBaseUrl(
  value: unknown,
  resolver?: HostResolver,
): Promise<EndpointValidationResult<string>> {
  if (typeof value !== "string") {
    return { ok: false, code: "invalid_base_url" };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: false, code: "invalid_base_url" };
  const verdict = await checkBaseUrl(trimmed, resolver);
  if (!verdict.ok) return { ok: false, code: "invalid_base_url" };
  return { ok: true, value: trimmed.replace(/\/+$/, "") };
}

export function endpointOriginOf(baseUrl: string): string {
  return new URL(baseUrl).origin;
}
