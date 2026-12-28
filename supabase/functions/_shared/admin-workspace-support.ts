const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export const readAdminWorkspaceSupportClaims = (authorization: string | null) => {
  try {
    const token = (authorization ?? "").replace(/^Bearer\s+/i, "").trim();
    const payloadSegment = token.split(".")[1];
    if (!payloadSegment) return null;
    const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const claims = asRecord(JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="))));
    const appMetadata = asRecord(claims.app_metadata);
    const sessionId = typeof appMetadata.moniger_admin_support_session_id === "string"
      ? appMetadata.moniger_admin_support_session_id
      : "";
    const adminUserId = typeof appMetadata.moniger_admin_support_admin_id === "string"
      ? appMetadata.moniger_admin_support_admin_id
      : "";
    const targetUserId = typeof claims.sub === "string" ? claims.sub : "";
    if (!sessionId && !adminUserId) return null;
    if (!sessionId || !adminUserId || !targetUserId) return { adminUserId: "", sessionId: "", targetUserId: "" };
    return { adminUserId, sessionId, targetUserId };
  } catch {
    return null;
  }
};

export const rejectAdminWorkspaceSupportRequest = (request: Request, corsHeaders: HeadersInit) => {
  if (!readAdminWorkspaceSupportClaims(request.headers.get("Authorization"))) return null;
  return new Response(JSON.stringify({ error: "This temporary admin workspace session is read-only and cannot use this action." }), {
    status: 403,
    headers: { ...corsHeaders, "Cache-Control": "no-store", "Content-Type": "application/json" },
  });
};
