import { handlePushKey } from "../../../../features/notifications/server/push-key-handler.ts";
import { getLocalStore } from "../../../../shared/local-store/local-store.ts";

export const dynamic = "force-dynamic";

export function GET() {
  return handlePushKey(getLocalStore());
}
