import {
  handleDeleteSubscription,
  handleSaveSubscription,
} from "../../../../features/notifications/server/notifications-handler.ts";
import { getLocalStore } from "../../../../shared/local-store/local-store.ts";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return handleSaveSubscription(request, getLocalStore());
}

export function DELETE(request: Request) {
  return handleDeleteSubscription(request, getLocalStore());
}
