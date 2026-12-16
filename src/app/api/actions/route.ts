import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { performAction } from "@/lib/actions";
import { jsonError } from "@/lib/api";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = (await req.json()) as { type: string; payload: unknown; clientId?: string; deviceTime?: string; offline?: boolean };
    const result = await performAction(user, body.type, body.payload, { clientId: body.clientId, deviceTime: body.deviceTime, offline: body.offline });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
