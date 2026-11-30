import { removeEndpoint } from "../../../../../features/connections/server/index.ts";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  return removeEndpoint((await params).id);
}
