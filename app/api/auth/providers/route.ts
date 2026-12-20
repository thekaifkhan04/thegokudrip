import { NextResponse } from "next/server";
import { getConfiguredOAuthProviders } from "@/lib/auth/oauth";

export async function GET() {
  return NextResponse.json({
    ok: true,
    providers: getConfiguredOAuthProviders(),
  });
}
