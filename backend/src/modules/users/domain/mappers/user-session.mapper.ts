import type { UserSessionRecord } from "../../ports/driven/user-session.record";
import type { UserSessionResponse } from "@planwise/shared";
import { deriveSessionDeviceClass } from "../session-label";

export function toUserSessionResponse(
  doc: UserSessionRecord,
  currentSessionId: string,
): UserSessionResponse {
  return {
    id: doc.id,
    sessionId: doc.sessionId,
    label: doc.label,
    deviceClass: doc.deviceClass ?? deriveSessionDeviceClass(doc.userAgent),
    userAgent: doc.userAgent,
    createdAt: doc.createdAt.toISOString(),
    lastSeenAt: doc.lastSeenAt.toISOString(),
    current: currentSessionId.length > 0 && doc.sessionId === currentSessionId,
  };
}
