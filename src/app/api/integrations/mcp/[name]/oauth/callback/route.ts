import { handleMcpOAuthCallback } from "../../../../../../../features/mcp/server/mcp-handlers.ts";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  return handleMcpOAuthCallback(request, (await params).name);
}
