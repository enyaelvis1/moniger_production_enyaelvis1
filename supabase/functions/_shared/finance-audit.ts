import type { MonigerSupabaseClient } from "./database.types.ts";
import { toJson } from "./json.ts";

export const recordFinanceAuditLog = async ({
  action,
  actorUserId = null,
  adminClient,
  businessId,
  detail = {},
  entityId = null,
  entityType = "payment",
  summary,
}: {
  action: string;
  actorUserId?: string | null;
  adminClient: MonigerSupabaseClient;
  businessId: string;
  detail?: Record<string, unknown>;
  entityId?: string | null;
  entityType?: string;
  summary: string;
}) => {
  try {
    const { error } = await adminClient.from("audit_logs").insert({
      action,
      actor_user_id: actorUserId,
      business_id: businessId,
      detail: toJson(detail),
      entity_id: entityId,
      entity_type: entityType,
      summary,
    });

    if (error) {
      throw error;
    }
  } catch (error) {
    console.error("Unable to record finance audit log", error);
  }
};
