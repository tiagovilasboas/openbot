/**
 * Route bindings for /api/connections: each handler gets the process-wide
 * dependencies, so route files only read params and delegate here.
 */
import { getVaultContext } from "../../key-vault/vault-context.ts";
import { migrateCustomEndpoints } from "../custom-endpoints/custom-endpoint-repository.ts";
import {
  handleDeleteCustomEndpoint,
  handleListCustomEndpoints,
  handleSaveCustomEndpoint,
} from "../custom-endpoints/custom-endpoints-handler.ts";
import { getConnectionsDeps } from "./connections-deps.ts";
import { handleDisconnect, handleStatus } from "./credential-handlers.ts";
import { handleCallback, handleStart } from "./oauth-handlers.ts";

export const startConnect = (request: Request, id: string) =>
  handleStart(request, id, getConnectionsDeps());

export const finishConnect = (request: Request, id: string) =>
  handleCallback(request, id, getConnectionsDeps());

export const connectionStatus = (id: string) =>
  handleStatus(id, getConnectionsDeps());

export const disconnect = (id: string) =>
  handleDisconnect(id, getConnectionsDeps());

function customEndpointsContext() {
  const { db, masterKey } = getVaultContext();
  migrateCustomEndpoints(db);
  return { db, masterKey };
}

export const listEndpoints = () =>
  handleListCustomEndpoints(customEndpointsContext().db);

export const saveEndpoint = (request: Request) =>
  handleSaveCustomEndpoint(request, customEndpointsContext());

export const removeEndpoint = (id: string) =>
  handleDeleteCustomEndpoint(id, customEndpointsContext().db);
