import {
  listEndpoints,
  saveEndpoint,
} from "../../../../features/connections/server/index.ts";

export const dynamic = "force-dynamic";

export function GET() {
  return listEndpoints();
}

export function POST(request: Request) {
  return saveEndpoint(request);
}
