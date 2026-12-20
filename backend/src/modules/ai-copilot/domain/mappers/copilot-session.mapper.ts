import type { CopilotSessionRecord } from "../../../organizations/ports/driven/copilot-session.record";
import type { CopilotSessionResponse } from "@planwise/shared";

export function toCopilotSessionResponse(
  doc: CopilotSessionRecord,
  quotaRemaining?: number,
): CopilotSessionResponse {
  const createdAt = doc.createdAt as Date | undefined;
  const updatedAt = doc.updatedAt as Date | undefined;
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    userId: doc.userId,
    userName: doc.userName,
    createdAt: createdAt?.toISOString?.() ?? new Date(0).toISOString(),
    updatedAt: updatedAt?.toISOString?.(),
    transcript: doc.transcript,
    audioAvailable: doc.audioAvailable === true,
    intent: doc.intent,
    status: doc.status,
    decision: doc.decision ?? null,
    message: doc.message,
    actions: doc.actions ?? [],
    approxTokens: doc.approxTokens,
    ...(quotaRemaining != null ? { quotaRemaining } : {}),
  };
}
