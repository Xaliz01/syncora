import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { activeDocumentFilter, type UserSessionResponse } from "@planwise/shared";
import { AbstractUserSessionsService } from "../ports/driving/user-sessions.service.port";
import { deriveSessionDeviceClass, deriveSessionLabel } from "./session-label";
import { toUserSessionResponse } from "./mappers/user-session.mapper";
import { AbstractUserRepository } from "../ports/driven/user.repository.port";
import { AbstractUserSessionRepository } from "../ports/driven/user-session.repository.port";

const SESSION_LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;
const MAX_USER_AGENT_LENGTH = 400;

@Injectable()
export class UserSessionsService extends AbstractUserSessionsService {
  constructor(
    private readonly users: AbstractUserRepository,
    private readonly sessions: AbstractUserSessionRepository,
  ) {
    super();
  }

  async createSession(
    userId: string,
    options?: { userAgent?: string },
  ): Promise<{ sessionId: string }> {
    const doc = await this.users.findOne({ _id: userId, ...activeDocumentFilter });
    if (!doc) throw new NotFoundException("User not found");

    const now = new Date();
    const sessionId = randomUUID();
    const rawUa = options?.userAgent?.trim() ?? "";
    const userAgent = rawUa ? rawUa.slice(0, MAX_USER_AGENT_LENGTH) : undefined;
    const deviceClass = deriveSessionDeviceClass(userAgent);

    await this.sessions.deleteMany({ userId, deviceClass });

    const legacy = await this.sessions.find({ userId, deviceClass: { $exists: false } });
    const legacyIds = legacy
      .filter((s) => deriveSessionDeviceClass(s.userAgent) === deviceClass)
      .map((s) => s.id);
    if (legacyIds.length > 0) {
      await this.sessions.deleteMany({ _id: { $in: legacyIds } });
    }

    await this.sessions.create({
      userId,
      sessionId,
      deviceClass,
      label: deriveSessionLabel(userAgent),
      userAgent,
      createdAt: now,
      lastSeenAt: now,
    });

    await this.users.updateOne(
      { _id: userId },
      { $set: { lastLoginAt: now }, $unset: { activeSessionId: "" } },
    );

    return { sessionId };
  }

  async validateSession(userId: string, sessionId: string): Promise<{ valid: boolean }> {
    if (!sessionId?.trim()) {
      return { valid: false };
    }
    const session = await this.sessions.findOne({ userId, sessionId: sessionId.trim() });
    if (!session) return { valid: false };

    const now = Date.now();
    if (now - session.lastSeenAt.getTime() >= SESSION_LAST_SEEN_THROTTLE_MS) {
      session.lastSeenAt = new Date(now);
      await this.sessions.save(session).catch(() => undefined);
    }

    await this.users.updateOne(
      { _id: userId, lastLoginAt: null },
      { $set: { lastLoginAt: session.createdAt ?? new Date(now) } },
    );

    return { valid: true };
  }

  async revokeSession(userId: string, sessionId?: string): Promise<void> {
    const user = await this.users.findOne({ _id: userId, ...activeDocumentFilter });
    if (!user) throw new NotFoundException("User not found");

    if (sessionId?.trim()) {
      await this.sessions.deleteOne({ userId, sessionId: sessionId.trim() });
      return;
    }
    await this.sessions.deleteMany({ userId });
    await this.users.updateOne({ _id: userId }, { $unset: { activeSessionId: "" } });
  }

  async revokeOtherSessions(userId: string, keepSessionId: string): Promise<void> {
    const user = await this.users.findOne({ _id: userId, ...activeDocumentFilter });
    if (!user) throw new NotFoundException("User not found");
    const keep = keepSessionId.trim();
    if (!keep) {
      throw new BadRequestException("sessionId courant requis");
    }
    await this.sessions.deleteMany({ userId, sessionId: { $ne: keep } });
  }

  async listSessions(userId: string, currentSessionId?: string): Promise<UserSessionResponse[]> {
    const user = await this.users.findOne({ _id: userId, ...activeDocumentFilter });
    if (!user) throw new NotFoundException("User not found");

    const docs = await this.sessions.find({ userId }, { sort: { lastSeenAt: -1 } });
    const current = currentSessionId?.trim() ?? "";
    return docs.map((doc) => toUserSessionResponse(doc, current));
  }

  async getLatestLastSeenByUserIds(userIds: string[]): Promise<Record<string, string>> {
    const ids = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) return {};

    const rows = await this.sessions.aggregate<{
      _id: string;
      lastSeenAt: Date;
    }>([
      { $match: { userId: { $in: ids } } },
      { $group: { _id: "$userId", lastSeenAt: { $max: "$lastSeenAt" } } },
    ]);

    const out: Record<string, string> = {};
    for (const row of rows) {
      if (row._id && row.lastSeenAt) {
        out[row._id] = new Date(row.lastSeenAt).toISOString();
      }
    }
    return out;
  }

  async listUserIdsActiveSince(
    since: Date,
    options?: { limit?: number; offset?: number; userIds?: string[] },
  ): Promise<{ userIds: string[]; total: number }> {
    const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);
    const match: Record<string, unknown> = { lastSeenAt: { $gte: since } };
    const scoped = options?.userIds?.map((id) => id.trim()).filter(Boolean);
    if (scoped && scoped.length > 0) {
      match.userId = { $in: [...new Set(scoped)] };
    } else if (scoped && scoped.length === 0) {
      return { userIds: [], total: 0 };
    }

    const grouped = await this.sessions.aggregate<{
      _id: string;
      lastSeenAt: Date;
    }>([
      { $match: match },
      { $group: { _id: "$userId", lastSeenAt: { $max: "$lastSeenAt" } } },
      { $sort: { lastSeenAt: -1 } },
    ]);

    const total = grouped.length;
    const userIds = grouped.slice(offset, offset + limit).map((r) => r._id);
    return { userIds, total };
  }

  async listAllDistinctUserIdsActiveSince(since: Date): Promise<string[]> {
    const grouped = await this.sessions.aggregate<{
      _id: string;
    }>([{ $match: { lastSeenAt: { $gte: since } } }, { $group: { _id: "$userId" } }]);
    return grouped.map((r) => r._id).filter(Boolean);
  }
}
