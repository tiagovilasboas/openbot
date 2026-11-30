import {
  handleListMcpServers,
  handlePostMcpServer,
} from "../../../../features/mcp/server/mcp-handlers.ts";

export const dynamic = "force-dynamic";

export const GET = () => handleListMcpServers();
export const POST = (request: Request) => handlePostMcpServer(request);
