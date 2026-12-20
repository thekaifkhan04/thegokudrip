import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { getSecretKey } from "./session";

export type OAuthProviderId = "google" | "github";
export type OAuthScope = "customer" | "admin";

export interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
  provider: OAuthProviderId;
  scope: OAuthScope;
  next: string;
}

export interface OAuthUserProfile {
  provider: OAuthProviderId;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}

export function isSupportedOAuthProvider(value: string): value is OAuthProviderId {
  return value === "google" || value === "github";
}

export function getConfiguredOAuthProviders(): Record<OAuthProviderId, boolean> {
  return {
    google: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
    ),
    github: Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim(),
    ),
  };
}

function getProviderCredentials(provider: OAuthProviderId) {
  if (provider === "google") {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
    return { clientId, clientSecret };
  }
  const clientId = process.env.GITHUB_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || "";
  return { clientId, clientSecret };
}

export function sanitizeRedirectPath(rawPath: string | null, fallback: string): string {
  if (!rawPath) return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}

export function resolveSiteOrigin(request: Request): string {
  const url = new URL(request.url);
  if (process.env.NODE_ENV !== "production") {
    return url.origin;
  }
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && configured.startsWith("http")) {
    return configured.replace(/\/+$/, "");
  }
  return url.origin;
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export async function signOAuthStateCookie(payload: OAuthStatePayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getSecretKey("AUTH_SECRET"));
}

export async function verifyOAuthStateCookie(token: string): Promise<OAuthStatePayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey("AUTH_SECRET"));
    if (
      typeof payload.state !== "string" ||
      typeof payload.codeVerifier !== "string" ||
      !isSupportedOAuthProvider(String(payload.provider)) ||
      (payload.scope !== "customer" && payload.scope !== "admin") ||
      typeof payload.next !== "string"
    ) {
      return null;
    }
    return {
      state: payload.state,
      codeVerifier: payload.codeVerifier,
      provider: payload.provider as OAuthProviderId,
      scope: payload.scope,
      next: payload.next,
    };
  } catch {
    return null;
  }
}

export function buildAuthorizationUrl(params: {
  provider: OAuthProviderId;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scope: OAuthScope;
}): string {
  const { clientId, clientSecret } = getProviderCredentials(params.provider);
  if (!clientId || !clientSecret) {
    throw new Error(`${params.provider.toUpperCase()} OAuth is not configured on the server.`);
  }

  if (params.provider === "google") {
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", params.redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", params.state);
    authUrl.searchParams.set("code_challenge", params.codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("prompt", params.scope === "admin" ? "select_account" : "consent");
    return authUrl.toString();
  }

  const ghUrl = new URL("https://github.com/login/oauth/authorize");
  ghUrl.searchParams.set("client_id", clientId);
  ghUrl.searchParams.set("redirect_uri", params.redirectUri);
  ghUrl.searchParams.set("scope", "read:user user:email");
  ghUrl.searchParams.set("state", params.state);
  return ghUrl.toString();
}

export async function exchangeCodeForProfile(params: {
  provider: OAuthProviderId;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<OAuthUserProfile> {
  const { clientId, clientSecret } = getProviderCredentials(params.provider);
  if (!clientId || !clientSecret) {
    throw new Error(`${params.provider.toUpperCase()} OAuth is not configured on the server.`);
  }

  if (params.provider === "google") {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: "authorization_code",
        code_verifier: params.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      throw new Error(`Google token exchange failed (${tokenRes.status}).`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new Error("Google access token missing from exchange response.");
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userRes.ok) {
      throw new Error(`Failed to fetch Google user profile (${userRes.status}).`);
    }

    const profile = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new Error("Google account did not return an email identifier.");
    }

    return {
      provider: "google",
      providerAccountId: profile.sub,
      email: profile.email.toLowerCase(),
      emailVerified: Boolean(profile.email_verified),
      name: profile.name?.trim() || profile.email.split("@")[0],
      avatarUrl: profile.picture ?? null,
    };
  }

  // GitHub OAuth flow
  const ghTokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code: params.code,
      redirect_uri: params.redirectUri,
    }),
  });

  if (!ghTokenRes.ok) {
    throw new Error(`GitHub token exchange failed (${ghTokenRes.status}).`);
  }

  const ghTokenData = (await ghTokenRes.json()) as { access_token?: string };
  if (!ghTokenData.access_token) {
    throw new Error("GitHub access token missing from exchange response.");
  }

  const headers = {
    Authorization: `Bearer ${ghTokenData.access_token}`,
    Accept: "application/vnd.github+json",
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch("https://api.github.com/user", { headers }),
    fetch("https://api.github.com/user/emails", { headers }),
  ]);

  if (!userRes.ok) {
    throw new Error(`Failed to fetch GitHub user profile (${userRes.status}).`);
  }

  const ghUser = (await userRes.json()) as {
    id?: number;
    name?: string | null;
    login?: string;
    avatar_url?: string | null;
    email?: string | null;
  };

  let email = ghUser.email?.toLowerCase() || "";
  let emailVerified = false;

  if (emailsRes.ok) {
    const emails = (await emailsRes.json()) as {
      email: string;
      primary: boolean;
      verified: boolean;
    }[];
    const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
    if (primary) {
      email = primary.email.toLowerCase();
      emailVerified = true;
    }
  }

  if (!ghUser.id || !email) {
    throw new Error("GitHub account has no verified email address.");
  }

  return {
    provider: "github",
    providerAccountId: String(ghUser.id),
    email,
    emailVerified,
    name: ghUser.name?.trim() || ghUser.login || email.split("@")[0],
    avatarUrl: ghUser.avatar_url ?? null,
  };
}
