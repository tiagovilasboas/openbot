import { handleSetChannelOwner } from "../../../../../features/crew/channel/server/channel-owner-handler.ts";
import { getLocalStore } from "../../../../../shared/local-store/local-store.ts";

export const dynamic = "force-dynamic";

export function PUT(request: Request) {
  return handleSetChannelOwner(request, getLocalStore());
}
