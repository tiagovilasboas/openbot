import { handleNews } from "../../../../features/notifications/server/notifications-handler.ts";
import { getLocalStore } from "../../../../shared/local-store/local-store.ts";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return handleNews(request, getLocalStore());
}
