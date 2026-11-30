import type { DatabaseSync } from "node:sqlite";
import {
  migrateKeyVault,
  saveProviderKey,
} from "../../key-vault/provider-key-repository.ts";
import { validateKey } from "../../key-vault/vault-validation.ts";
import type { HostResolver } from "../../model/base-url-guard.ts";
import {
  failure,
  json,
  noContent,
  readJsonObject,
} from "../server/connection-response.ts";
import {
  deleteCustomEndpoint,
  listCustomEndpoints,
  saveCustomEndpoint,
} from "./custom-endpoint-repository.ts";
import {
  endpointOriginOf,
  validateDefaultModel,
  validateEndpointBaseUrl,
  validateEndpointId,
  validateEndpointName,
} from "./custom-endpoint-validation.ts";

export type CustomEndpointsContext = {
  db: DatabaseSync;
  masterKey?: Buffer;
  resolver?: HostResolver;
};

export function handleListCustomEndpoints(db: DatabaseSync): Response {
  return json({ endpoints: listCustomEndpoints(db) });
}

export async function handleSaveCustomEndpoint(
  request: Request,
  context: CustomEndpointsContext,
): Promise<Response> {
  const body = await readJsonObject(request);
  if (!body) return failure("invalid_body", 400);

  let id: string | undefined;
  if (body.id !== undefined) {
    const validId = validateEndpointId(body.id);
    if (!validId.ok) return failure(validId.code, 400);
    id = validId.value;
  }

  const name = validateEndpointName(body.name);
  if (!name.ok) return failure(name.code, 400);

  const baseUrl = await validateEndpointBaseUrl(body.baseUrl, context.resolver);
  if (!baseUrl.ok) return failure(baseUrl.code, 400);

  const defaultModel = validateDefaultModel(body.defaultModel);
  if (!defaultModel.ok) return failure(defaultModel.code, 400);

  if (body.apiKey !== undefined && body.apiKey !== "") {
    const key = validateKey(body.apiKey);
    if (!key.ok) return failure(key.code, 400);
    if (context.masterKey) {
      migrateKeyVault(context.db);
      saveProviderKey(context.db, context.masterKey, {
        provider: "router",
        origin: endpointOriginOf(baseUrl.value),
        key: key.value,
      });
    }
  }

  const saved = saveCustomEndpoint(context.db, {
    id,
    name: name.value,
    baseUrl: baseUrl.value,
    defaultModel: defaultModel.value,
  });
  return json(saved);
}

export function handleDeleteCustomEndpoint(
  rawId: string,
  db: DatabaseSync,
): Response {
  const id = validateEndpointId(rawId);
  if (!id.ok) return failure(id.code, 400);
  if (!deleteCustomEndpoint(db, id.value)) return failure("not_found", 404);
  return noContent();
}
