import type { PushSubscriptionRecord } from "../../ports/driven/push-subscription.record";
import type { PushSubscriptionResponse } from "@planwise/shared";

export function toPushSubscriptionResponse(doc: PushSubscriptionRecord): PushSubscriptionResponse {
  return {
    id: doc.id,
    userId: doc.userId,
    organizationId: doc.organizationId,
    endpoint: doc.endpoint,
    createdAt: doc.createdAt?.toISOString(),
  };
}
