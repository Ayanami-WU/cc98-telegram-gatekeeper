import type { Cc98Profile, Env } from "../types";

interface AuthorizeUrls {
  directUrl: string;
  vpnUrl: string;
}

export function buildAuthorizeUrls(env: Env, state: string): AuthorizeUrls {
  const encoded = new URLSearchParams({
    client_id: env.CC98_CLIENT_ID,
    response_type: "code",
    scope: "openid",
    redirect_uri: env.CC98_REDIRECT_URI,
    state,
  }).toString();

  return {
    directUrl: `https://openid.cc98.org/connect/authorize?${encoded}`,
    vpnUrl: `http://openid-cc98-org-s.webvpn.zju.edu.cn:8001/connect/authorize?${encoded}`,
  };
}

export async function exchangeCodeForProfile(
  env: Env,
  code: string,
): Promise<Cc98Profile> {
  const response = await fetch("https://openid.cc98.org/connect/token", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: env.CC98_CLIENT_ID,
      client_secret: env.CC98_CLIENT_SECRET,
      code,
      grant_type: "authorization_code",
      redirect_uri: env.CC98_REDIRECT_URI,
    }),
  });

  if (!response.ok) {
    throw new Error(`CC98 token exchange failed with ${response.status}`);
  }

  const data = (await response.json()) as { id_token?: string };
  if (!data.id_token) {
    throw new Error("CC98 token response did not include id_token");
  }

  const payload = decodeJwtPayload(data.id_token) as { sub?: string; name?: string };
  if (!payload.sub || !payload.name) {
    throw new Error("CC98 id_token payload missing sub or name");
  }

  return {
    userId: payload.sub,
    userName: payload.name,
  };
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length < 2) {
    throw new Error("Malformed JWT payload");
  }

  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const json = atob(padded);
  return JSON.parse(json) as Record<string, unknown>;
}
