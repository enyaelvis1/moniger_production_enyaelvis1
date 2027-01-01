import type { MonigerSupabaseClient } from "./database.types.ts";

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export type AdminWorkspaceSupportTokenClaims = {
  authSessionId: string;
  targetUserId: string;
  legacySessionId: string | null;
  legacyAdminUserId: string | null;
  hasLegacySupportMarker: boolean;
};

export const readAdminWorkspaceSupportClaims = (authorization: string | null): AdminWorkspaceSupportTokenClaims | null => {
  try {
    const token = (authorization ?? "").replace(/^Bearer\s+/i, "").trim();
    const payloadSegment = token.split(".")[1];
    if (!payloadSegment) return null;
    const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const claims = asRecord(JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="))));
    const appMetadata = asRecord(claims.app_metadata);
    const rawLegacySessionId = appMetadata.moniger_admin_support_session_id;
    const rawLegacyAdminUserId = appMetadata.moniger_admin_support_admin_id;
    const hasLegacySupportMarker = rawLegacySessionId !== undefined || rawLegacyAdminUserId !== undefined;
    const authSessionId = typeof claims.session_id === "string" ? claims.session_id : "";
    const targetUserId = typeof claims.sub === "string" ? claims.sub : "";
    if (!authSessionId || !targetUserId) return null;

    return {
      authSessionId,
      targetUserId,
      legacySessionId: typeof rawLegacySessionId === "string" ? rawLegacySessionId : null,
      legacyAdminUserId: typeof rawLegacyAdminUserId === "string" ? rawLegacyAdminUserId : null,
      hasLegacySupportMarker,
    };
  } catch {
    return null;
  }
};

export const rejectAdminWorkspaceSupportRequest = async (
  request: Request,
  adminClient: MonigerSupabaseClient,
  corsHeaders: HeadersInit,
) => {
  const claims = readAdminWorkspaceSupportClaims(request.headers.get("Authorization"));
  if (!claims) return null;

  let sessionQuery = adminClient
    .from("admin_workspace_support_sessions")
    .select("id")
    .eq("target_user_id", claims.targetUserId)
    .limit(1);

  if (claims.hasLegacySupportMarker) {
    if (!claims.legacySessionId || !claims.legacyAdminUserId) return supportDenied(corsHeaders);
    sessionQuery = sessionQuery
      .eq("id", claims.legacySessionId)
      .eq("admin_user_id", claims.legacyAdminUserId);
  } else {
    sessionQuery = sessionQuery.eq("auth_session_id", claims.authSessionId);
  }

  const { data, error } = await sessionQuery.maybeSingle();
  if (error) {
    return new Response(JSON.stringify({ error: "Workspace support access could not be verified." }), {
      status: 503,
      headers: { ...corsHeaders, "Cache-Control": "no-store", "Content-Type": "application/json" },
    });
  }
  return data ? supportDenied(corsHeaders) : null;
};

const supportDenied = (corsHeaders: HeadersInit) => new Response(
  JSON.stringify({ error: "This temporary admin workspace session is read-only and cannot use this action." }),
  {
    status: 403,
    headers: { ...corsHeaders, "Cache-Control": "no-store", "Content-Type": "application/json" },
  },
);
