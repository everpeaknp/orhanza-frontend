import { handleNextStudioRequest } from "@/lib/suit-studio-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleNextStudioRequest(req);
}

export function POST(req: Request) {
  return handleNextStudioRequest(req);
}
