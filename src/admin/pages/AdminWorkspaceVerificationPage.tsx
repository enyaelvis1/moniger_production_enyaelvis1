import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Clock3, Eye, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  AdminBadge,
  AdminEmpty,
  AdminPageHeader,
  AdminSectionCard,
  AdminTableHead,
  AdminTableWrapper,
  formatAdminCurrency,
  formatAdminDate,
  formatAdminDateTime,
} from "@/admin/components/AdminUi";
import {
  createAdminQueryKey,
  invokeAdminConsole,
  useAdminConsoleQuery,
  type AdminWorkspaceSupportSnapshot,
} from "@/admin/lib/admin-console";
import { useQueryClient } from "@tanstack/react-query";

const formatRemainingTime = (milliseconds: number) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
};

const AdminWorkspaceVerificationPage = () => {
  const { sessionId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user: adminUser } = useAuth();
  const [now, setNow] = useState(Date.now());
  const [isEnding, setIsEnding] = useState(false);
  const [hasExpired, setHasExpired] = useState(false);
  const expiryCleanupStarted = useRef(false);
  const snapshotQuery = useAdminConsoleQuery<AdminWorkspaceSupportSnapshot>(
    "support.workspace.snapshot",
    { sessionId },
    Boolean(sessionId),
  );
  const snapshot = snapshotQuery.data;
  const expiresAt = snapshot ? new Date(snapshot.session.expiresAt).getTime() : 0;
  const remaining = expiresAt - now;
  const expired = hasExpired || Boolean(snapshot && remaining <= 0);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (expired) {
      setHasExpired(true);
      queryClient.removeQueries({ queryKey: createAdminQueryKey("support.workspace.snapshot", { sessionId }) });
    }
  }, [expired, queryClient, sessionId]);

  useEffect(() => {
    if (!expired || expiryCleanupStarted.current || !sessionId) return;
    expiryCleanupStarted.current = true;
    void invokeAdminConsole("support.workspace.end", { sessionId }).catch(() => undefined);
  }, [expired, sessionId]);

  const endSession = async () => {
    if (isEnding || !sessionId) return;
    setIsEnding(true);
    try {
      await invokeAdminConsole("support.workspace.end", { sessionId });
      queryClient.removeQueries({ queryKey: createAdminQueryKey("support.workspace.snapshot", { sessionId }) });
      navigate("/admin/users", { replace: true });
    } catch (error) {
      toast({
        title: "Could not end verification",
        description: error instanceof Error ? error.message : "The session will still expire automatically.",
        variant: "destructive",
      });
    } finally {
      setIsEnding(false);
    }
  };

  const subscriptionLabel = snapshot?.subscription
    ? `${snapshot.subscription.plan} · ${snapshot.subscription.status}`
    : "No subscription record";
  const summaryCards = useMemo(() => snapshot ? [
    { label: "Invoices", value: snapshot.stats.invoices.toLocaleString() },
    { label: "Bills", value: snapshot.stats.bills.toLocaleString() },
    { label: "Customers", value: snapshot.stats.customers.toLocaleString() },
    { label: "Team members", value: snapshot.stats.members.toLocaleString() },
  ] : [], [snapshot]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Workspace verification"
        subtitle={snapshot ? `${snapshot.business.name} · ${snapshot.target.email ?? snapshot.target.userId}` : "Loading the authorized workspace snapshot..."}
        action={(
          <Button variant="outline" onClick={() => void endSession()} disabled={!sessionId || isEnding}>
            <ArrowLeft size={15} aria-hidden="true" />
            {isEnding ? "Ending..." : "End verification"}
          </Button>
        )}
      />

      {snapshotQuery.isLoading ? <AdminTableWrapper><div className="p-6 text-sm text-muted-foreground">Loading workspace records...</div></AdminTableWrapper> : null}
      {snapshotQuery.error ? (
        <div className="space-y-4">
          <AdminEmpty
            icon={AlertTriangle}
            title="Workspace view unavailable"
            description={snapshotQuery.error instanceof Error ? snapshotQuery.error.message : "The support session ended, expired, or could not be verified."}
          />
          <Button variant="outline" onClick={() => navigate("/admin/users", { replace: true })}>Back to Users</Button>
        </div>
      ) : null}

      {snapshot && expired ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert">
          This verification session expired. Workspace data is hidden. Start a new session if more review is needed.
        </div>
      ) : null}

      {snapshot && !expired ? (
        <>
          <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 sm:p-5" aria-label="Read-only support session notice">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="flex gap-3">
                <div className="mt-0.5 rounded-lg bg-amber-100 p-2 text-amber-800"><Eye size={18} aria-hidden="true" /></div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-amber-950">Read-only support view</p>
                    <AdminBadge tone="warning">Admin access audited</AdminBadge>
                  </div>
                  <p className="mt-1 text-sm text-amber-950/70">
                    Signed in as {adminUser?.email ?? "your admin account"}. No customer credentials or workspace write access are being used.
                  </p>
                  <p className="mt-2 text-sm text-amber-950/90"><span className="font-medium">Reason:</span> {snapshot.session.reason}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-amber-950">
                <Clock3 size={15} aria-hidden="true" />
                Expires in <span className="font-mono font-semibold">{formatRemainingTime(remaining)}</span>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Workspace summary">
            {summaryCards.map((card) => (
              <div key={card.label} className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{card.label}</p>
                <p className="mt-2 text-2xl font-semibold text-card-foreground">{card.value}</p>
              </div>
            ))}
          </section>

          <AdminSectionCard title="Workspace and access status">
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2 text-sm">
                <p><span className="text-muted-foreground">Workspace:</span> <span className="font-medium">{snapshot.business.name}</span></p>
                <p><span className="text-muted-foreground">Legal name:</span> {snapshot.business.legalName ?? "Not provided"}</p>
                <p><span className="text-muted-foreground">Selected user:</span> {snapshot.target.fullName ?? snapshot.target.email ?? "Unavailable"}</p>
                <p><span className="text-muted-foreground">Workspace created:</span> {formatAdminDate(snapshot.business.createdAt)}</p>
              </div>
              <div className="space-y-2 text-sm">
                <p><span className="text-muted-foreground">Subscription:</span> <span className="capitalize">{subscriptionLabel}</span></p>
                {snapshot.subscription ? <>
                  <p><span className="text-muted-foreground">Recorded plan amount:</span> {formatAdminCurrency(snapshot.subscription.amount, snapshot.subscription.currency)} / {snapshot.subscription.billingCycle}</p>
                  <p><span className="text-muted-foreground">Provider:</span> {snapshot.subscription.provider}</p>
                  <p><span className="text-muted-foreground">Next renewal:</span> {snapshot.subscription.nextRenewalAt ? formatAdminDateTime(snapshot.subscription.nextRenewalAt) : "Not scheduled"}</p>
                </> : null}
                <p><span className="text-muted-foreground">Workspace wallet:</span> {snapshot.wallet
                  ? `${formatAdminCurrency(snapshot.wallet.availableBalance, snapshot.wallet.currency)} available (${formatAdminCurrency(snapshot.wallet.reservedBalance, snapshot.wallet.currency)} reserved)`
                  : "No wallet created"}</p>
              </div>
            </div>
          </AdminSectionCard>

          <Tabs defaultValue="invoices" className="space-y-4">
            <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
              {["invoices", "bills", "customers", "vendors", "team", "payments"].map((tab) => (
                <TabsTrigger key={tab} value={tab} className="capitalize data-[state=active]:bg-blue-600 data-[state=active]:text-white">{tab}</TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="invoices">
              <AdminSectionCard title={`Recent invoices (${snapshot.stats.invoices})`}>
                {snapshot.invoices.length ? <AdminTableWrapper><table className="min-w-full text-left text-sm text-muted-foreground"><AdminTableHead><tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Issue date</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Status</th></tr></AdminTableHead><tbody>{snapshot.invoices.map((row) => <tr key={row.id} className="border-b border-border"><td className="px-4 py-3 font-medium text-card-foreground">{row.invoiceNumber}</td><td className="px-4 py-3">{formatAdminDate(row.issueDate)}</td><td className="px-4 py-3">{formatAdminDate(row.dueDate)}</td><td className="px-4 py-3">{formatAdminCurrency(row.amount, row.currency)}</td><td className="px-4 py-3">{formatAdminCurrency(row.amountPaid, row.currency)}</td><td className="px-4 py-3 capitalize">{row.status}</td></tr>)}</tbody></table></AdminTableWrapper> : <p className="text-sm text-muted-foreground">No invoices found.</p>}
              </AdminSectionCard>
            </TabsContent>

            <TabsContent value="bills">
              <AdminSectionCard title={`Recent bills (${snapshot.stats.bills})`}>
                {snapshot.bills.length ? <AdminTableWrapper><table className="min-w-full text-left text-sm text-muted-foreground"><AdminTableHead><tr><th className="px-4 py-3">Bill</th><th className="px-4 py-3">Bill date</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Status</th></tr></AdminTableHead><tbody>{snapshot.bills.map((row) => <tr key={row.id} className="border-b border-border"><td className="px-4 py-3 font-medium text-card-foreground">{row.billNumber}</td><td className="px-4 py-3">{formatAdminDate(row.billDate)}</td><td className="px-4 py-3">{formatAdminDate(row.dueDate)}</td><td className="px-4 py-3">{formatAdminCurrency(row.amount, row.currency)}</td><td className="px-4 py-3">{formatAdminCurrency(row.amountPaid, row.currency)}</td><td className="px-4 py-3 capitalize">{row.status}</td></tr>)}</tbody></table></AdminTableWrapper> : <p className="text-sm text-muted-foreground">No bills found.</p>}
              </AdminSectionCard>
            </TabsContent>

            <TabsContent value="customers">
              <AdminSectionCard title={`Recent customers (${snapshot.stats.customers})`}>
                {snapshot.customers.length ? <AdminTableWrapper><table className="min-w-full text-left text-sm text-muted-foreground"><AdminTableHead><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Added</th></tr></AdminTableHead><tbody>{snapshot.customers.map((row) => <tr key={row.id} className="border-b border-border"><td className="px-4 py-3 font-medium text-card-foreground">{row.name}</td><td className="px-4 py-3">{row.email ?? "—"}</td><td className="px-4 py-3">{row.phone ?? "—"}</td><td className="px-4 py-3">{formatAdminDate(row.createdAt)}</td></tr>)}</tbody></table></AdminTableWrapper> : <p className="text-sm text-muted-foreground">No customers found.</p>}
              </AdminSectionCard>
            </TabsContent>

            <TabsContent value="vendors">
              <AdminSectionCard title={`Recent vendors (${snapshot.stats.vendors})`}>
                {snapshot.vendors.length ? <AdminTableWrapper><table className="min-w-full text-left text-sm text-muted-foreground"><AdminTableHead><tr><th className="px-4 py-3">Vendor</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Phone</th></tr></AdminTableHead><tbody>{snapshot.vendors.map((row) => <tr key={row.id} className="border-b border-border"><td className="px-4 py-3 font-medium text-card-foreground">{row.businessName}</td><td className="px-4 py-3">{row.contactName ?? "—"}</td><td className="px-4 py-3">{row.email ?? "—"}</td><td className="px-4 py-3">{row.phone ?? "—"}</td></tr>)}</tbody></table></AdminTableWrapper> : <p className="text-sm text-muted-foreground">No vendors found.</p>}
              </AdminSectionCard>
            </TabsContent>

            <TabsContent value="team">
              <AdminSectionCard title={`Workspace team (${snapshot.stats.members})`}>
                {snapshot.members.length ? <AdminTableWrapper><table className="min-w-full text-left text-sm text-muted-foreground"><AdminTableHead><tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Joined</th></tr></AdminTableHead><tbody>{snapshot.members.map((row, index) => <tr key={`${row.name}-${index}`} className="border-b border-border"><td className="px-4 py-3 font-medium text-card-foreground">{row.name}</td><td className="px-4 py-3 capitalize">{row.role}</td><td className="px-4 py-3 capitalize">{row.status}</td><td className="px-4 py-3">{formatAdminDate(row.joinedAt)}</td></tr>)}</tbody></table></AdminTableWrapper> : <p className="text-sm text-muted-foreground">No team members found.</p>}
              </AdminSectionCard>
            </TabsContent>

            <TabsContent value="payments">
              <AdminSectionCard title={`Recent payments (${snapshot.stats.payments})`}>
                {snapshot.payments.length ? <AdminTableWrapper><table className="min-w-full text-left text-sm text-muted-foreground"><AdminTableHead><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Counterparty</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th></tr></AdminTableHead><tbody>{snapshot.payments.map((row) => <tr key={row.id} className="border-b border-border"><td className="px-4 py-3">{formatAdminDate(row.paidOn ?? row.createdAt)}</td><td className="px-4 py-3">{row.counterparty ?? "—"}</td><td className="px-4 py-3 font-mono text-xs">{row.reference ?? "—"}</td><td className="px-4 py-3">{formatAdminCurrency(row.amount, row.currency)}</td><td className="px-4 py-3 capitalize">{row.status}</td></tr>)}</tbody></table></AdminTableWrapper> : <p className="text-sm text-muted-foreground">No payment records found.</p>}
              </AdminSectionCard>
            </TabsContent>
          </Tabs>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <LockKeyhole size={13} aria-hidden="true" />
            Bank account numbers, credentials, and provider secrets are excluded from this verification view.
          </div>
        </>
      ) : null}
    </div>
  );
};

export default AdminWorkspaceVerificationPage;
