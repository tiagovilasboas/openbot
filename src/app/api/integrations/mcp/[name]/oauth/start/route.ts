import { handleStartMcpOAuth } from "../../../../../../../features/mcp/server/mcp-handlers.ts";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  return handleStartMcpOAuth(request, (await params).name);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  return handleStartMcpOAuth(request, (await params).name);
}
