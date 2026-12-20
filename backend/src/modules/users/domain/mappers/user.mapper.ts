import type { UserRecord } from "../../ports/driven/user.record";
import type { AccountUserResponse, UserResponse } from "@planwise/shared";

export function isEmailVerified(doc: UserRecord): boolean {
  return doc.emailVerified !== false;
}

export function hasValidEmailVerificationOtp(doc: UserRecord, nowMs: number = Date.now()): boolean {
  return Boolean(
    doc.emailVerificationCodeHash &&
    doc.emailVerificationExpiresAt &&
    doc.emailVerificationExpiresAt.getTime() > nowMs,
  );
}

export function toUserBaseResponse(doc: UserRecord): Omit<UserResponse, "role"> {
  return {
    id: doc.id,
    organizationId: doc.organizationId!,
    email: doc.email,
    name: doc.name,
    status: doc.status,
    createdAt: doc.createdAt?.toISOString(),
    lastLoginAt: doc.lastLoginAt?.toISOString(),
  };
}

export function toAccountUserResponse(doc: UserRecord): AccountUserResponse {
  return {
    id: doc.id,
    email: doc.email,
    name: doc.name,
    status: doc.status,
    emailVerified: isEmailVerified(doc),
  };
}
