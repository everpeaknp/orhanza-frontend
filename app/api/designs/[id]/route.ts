import { handleNextStudioRequest } from "@/lib/suit-studio-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleNextStudioRequest(req);
}

export function PUT(req: Request) {
  return handleNextStudioRequest(req);
}

export function DELETE(req: Request) {
  return handleNextStudioRequest(req);
}
