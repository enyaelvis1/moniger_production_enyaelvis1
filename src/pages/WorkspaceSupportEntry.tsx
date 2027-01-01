import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  writeAdminWorkspaceSupportContext,
  readAdminWorkspaceSupportClaims,
  type AdminWorkspaceSupportContext,
} from "@/lib/admin-workspace-support";

const WorkspaceSupportEntry = () => {
  const [message, setMessage] = useState("Connecting to the authorized workspace session…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const nonce = new URLSearchParams(window.location.search).get("nonce");
    const opener = window.opener;
    if (!nonce || !opener) {
      setFailed(true);
      setMessage("This workspace session was not opened from the Moniger admin console.");
      return;
    }

    window.history.replaceState({}, document.title, "/support/workspace-entry");
    opener.postMessage({ nonce, type: "MONIGER_SUPPORT_READY" }, window.location.origin);

    const handleHandoff = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== opener || !event.data || typeof event.data !== "object") return;
      const payload = event.data as Record<string, unknown>;
      if (payload.type !== "MONIGER_SUPPORT_HANDOFF" || payload.nonce !== nonce) return;

      const accessToken = typeof payload.accessToken === "string" ? payload.accessToken : "";
      const contextValue = payload.context;
      if (!contextValue || typeof contextValue !== "object" || Array.isArray(contextValue)) {
        setFailed(true);
        setMessage("The admin console sent an incomplete workspace session.");
        opener.postMessage({ error: "Incomplete workspace session context.", nonce, type: "MONIGER_SUPPORT_SESSION_FAILED" }, window.location.origin);
        return;
      }

      const context = contextValue as AdminWorkspaceSupportContext;
      const claims = readAdminWorkspaceSupportClaims(accessToken);
      const requiredStrings = [
        context.adminUserId,
        context.adminEmail,
        context.businessId,
        context.authSessionId,
        context.expiresAt,
        context.reason,
        context.sessionId,
        context.targetUserId,
        context.targetEmail,
        context.targetName,
        context.workspaceName,
      ];
      const validContext = requiredStrings.every((value) => typeof value === "string" && value.length > 0)
        && Date.parse(context.expiresAt) > Date.now();
      const claimsMatchContext = claims?.targetUserId === context.targetUserId && (
        claims.hasLegacySupportMarker
          ? claims.legacySessionId === context.sessionId && claims.legacyAdminUserId === context.adminUserId
          : claims.authSessionId === context.authSessionId
      );
      if (!claims || !validContext || !context.authSessionId || !claimsMatchContext) {
        setFailed(true);
        setMessage("The workspace session or its expiry could not be verified.");
        opener.postMessage({ error: "The workspace session token did not match its support context.", nonce, type: "MONIGER_SUPPORT_SESSION_FAILED" }, window.location.origin);
        return;
      }

      try {
        writeAdminWorkspaceSupportContext(context);
        supabase.auth.stopAutoRefresh();
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: `support-session-${crypto.randomUUID()}`,
        });
        if (error) throw error;
        if (!data.user || data.user.id !== claims.targetUserId) {
          throw new Error("Supabase authenticated a different account than the selected workspace user.");
        }

        opener.postMessage({ nonce, type: "MONIGER_SUPPORT_SESSION_STARTED" }, window.location.origin);
        window.opener = null;
        window.location.replace("/dashboard");
      } catch (error) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
        setFailed(true);
        const errorMessage = error instanceof Error ? error.message.slice(0, 240) : "The workspace session could not be established.";
        setMessage(errorMessage);
        opener.postMessage({ error: errorMessage, nonce, type: "MONIGER_SUPPORT_SESSION_FAILED" }, window.location.origin);
      }
    };

    window.addEventListener("message", handleHandoff);
    return () => {
      window.removeEventListener("message", handleHandoff);
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-lg" aria-live="polite">
        <div className={`mb-4 inline-flex rounded-xl p-3 ${failed ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-800"}`}>
          <ShieldCheck size={22} aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold">Workspace support access</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
        {!failed ? <p className="mt-4 text-xs text-slate-500">This audited session is temporary and read-only.</p> : null}
      </section>
    </main>
  );
};

export default WorkspaceSupportEntry;
