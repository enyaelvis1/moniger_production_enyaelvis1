import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, ShieldAlert, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  clearAdminWorkspaceSupportContext,
  isAdminWorkspaceSupportToken,
  readAdminWorkspaceSupportClaims,
  readAdminWorkspaceSupportContext,
} from "@/lib/admin-workspace-support";

const remainingLabel = (milliseconds: number) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
};

const WorkspaceSupportSessionBanner = () => {
  const { session, user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const context = useMemo(() => readAdminWorkspaceSupportContext(), []);
  const [now, setNow] = useState(Date.now());
  const [validated, setValidated] = useState(false);
  const [ending, setEnding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const ended = useRef(false);
  const claims = readAdminWorkspaceSupportClaims(session?.access_token ?? "");
  const contextMatchesToken = Boolean(
    context && claims && user?.id === claims.targetUserId &&
    (claims.hasLegacySupportMarker
      ? context.sessionId === claims.legacySessionId && context.adminUserId === claims.legacyAdminUserId
      : context.authSessionId === claims.authSessionId),
  );

  const leaveSupportSession = useCallback(async (reason: string, notifyServer: boolean) => {
    if (ended.current) return;
    ended.current = true;
    setEnding(true);
    setMessage(reason);
    if (notifyServer && context?.sessionId) {
      await supabase.functions.invoke("workspace-support-session", {
        body: { action: "end", sessionId: context.sessionId },
      }).catch(() => undefined);
    }
    clearAdminWorkspaceSupportContext();
    supabase.auth.stopAutoRefresh();
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    queryClient.clear();
    navigate("/login", { replace: true, state: { message: reason } });
  }, [context?.sessionId, navigate, queryClient]);

  useEffect(() => {
    if (!contextMatchesToken || !context || !session?.access_token || !isAdminWorkspaceSupportToken(session.access_token, context)) {
      void leaveSupportSession("Workspace support access could not be validated. Sign in again to continue.", false);
      return;
    }

    let active = true;
    const validate = async () => {
      if (Date.parse(context.expiresAt) <= Date.now()) {
        await leaveSupportSession("This 20-minute workspace support session has expired.", true);
        return;
      }
      const { data, error } = await supabase.functions.invoke<{ active: boolean; expiresAt: string; reason: string }>("workspace-support-session", {
        body: { action: "status", sessionId: context.sessionId },
      });
      if (!active) return;
      if (error) {
        await leaveSupportSession("Workspace support access has ended or could not be confirmed. This tab has been signed out.", true);
        return;
      }
      if (!data?.active) {
        await leaveSupportSession("Workspace support access has ended. This tab has been signed out.", true);
        return;
      }
      setValidated(true);
    };

    void validate();
    const intervalId = window.setInterval(() => void validate(), 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [context, contextMatchesToken, leaveSupportSession, session?.access_token]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  if (!context) {
    return <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900" role="alert">{message ?? "This support session is missing its audit context. Signing out…"}</div>;
  }

  return (
    <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm" role="status" aria-live="polite">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-amber-100 p-2 text-amber-800"><ShieldAlert size={18} aria-hidden="true" /></div>
          <div>
            <p className="font-semibold">Admin support session · read-only</p>
            <p className="mt-1 text-sm text-amber-900/85">Viewing {context.workspaceName} as {context.targetName} ({context.targetEmail}). Record changes, payments, payouts, emails, and private files are blocked.</p>
            <p className="mt-1 text-xs text-amber-900/75">Admin: {context.adminEmail} · Reason: {context.reason}</p>
            {!validated ? <p className="mt-1 text-xs font-medium">Confirming session validity…</p> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium">
            <Clock3 size={15} aria-hidden="true" />
            {remainingLabel(Date.parse(context.expiresAt) - now)}
          </span>
          <Button variant="outline" size="sm" disabled={ending} onClick={() => void leaveSupportSession("Admin support access ended.", true)} className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100">
            <X size={14} aria-hidden="true" />
            {ending ? "Ending…" : "End support access"}
          </Button>
        </div>
      </div>
      {message ? <p className="mt-2 text-xs font-medium text-red-800">{message}</p> : null}
    </div>
  );
};

export default WorkspaceSupportSessionBanner;
