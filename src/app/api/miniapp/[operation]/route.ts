import { miniAppRequest } from "@/server/assistant/miniapp-http";

type Context = RouteContext<"/api/miniapp/[operation]">;
export async function GET(request: Request, { params }: Context) {
  return miniAppRequest(request, (await params).operation);
}
export async function POST(request: Request, { params }: Context) {
  return miniAppRequest(request, (await params).operation);
}
