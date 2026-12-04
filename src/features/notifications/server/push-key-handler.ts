import type { DatabaseSync } from "node:sqlite";
import { resolveMasterKey } from "../../key-vault/master-key.ts";
import { getVapidPublicKey } from "./vapid-keys.ts";

export function handlePushKey(
  db: DatabaseSync,
  masterKey: () => Buffer = resolveMasterKey,
): Response {
  return Response.json(
    { publicKey: getVapidPublicKey(db, masterKey()) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
