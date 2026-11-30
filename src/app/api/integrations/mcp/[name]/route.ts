import {
  handleDeleteMcpServer,
  handlePatchMcpServer,
} from "../../../../../features/mcp/server/mcp-handlers.ts";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  return handlePatchMcpServer(request, (await params).name);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  return handleDeleteMcpServer((await params).name);
}
