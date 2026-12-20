import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  cookieOptions,
} from "@/lib/auth/session";
import {
  buildAuthorizationUrl,
  createPkcePair,
  getConfiguredOAuthProviders,
  isSupportedOAuthProvider,
  resolveSiteOrigin,
  sanitizeRedirectPath,
  signOAuthStateCookie,
  type OAuthScope,
} from "@/lib/auth/oauth";
import { apiError } from "@/lib/utils/api-response";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const rl = await checkRateLimit(`oauth-init:${getClientIp(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return apiError("Too many authentication attempts. Please wait a minute.", 429);
  }

  const { provider } = await context.params;
  if (!isSupportedOAuthProvider(provider)) {
    return apiError("Unsupported OAuth provider.", 404);
  }

  const configured = getConfiguredOAuthProviders();
  if (!configured[provider]) {
    return apiError(`${provider.toUpperCase()} OAuth is not configured on the server.`, 503);
  }

  const { searchParams } = new URL(request.url);
  const scope: OAuthScope = searchParams.get("scope") === "admin" ? "admin" : "customer";
  const fallbackNext = scope === "admin" ? "/admin" : "/account";
  const next = sanitizeRedirectPath(searchParams.get("next"), fallbackNext);

  const origin = resolveSiteOrigin(request);
  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
  const state = crypto.randomBytes(24).toString("hex");
  const { codeVerifier, codeChallenge } = createPkcePair();

  const authUrl = buildAuthorizationUrl({
    provider,
    redirectUri,
    state,
    codeChallenge,
    scope,
  });

  const signedState = await signOAuthStateCookie({
    state,
    codeVerifier,
    provider,
    scope,
    next,
  });

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE, signedState, cookieOptions(60 * 10));
  return res;
}
