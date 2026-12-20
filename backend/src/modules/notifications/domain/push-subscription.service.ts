import { Injectable, Logger } from "@nestjs/common";
import * as webpush from "web-push";
import type { PushSubscriptionResponse } from "@planwise/shared";
import { AbstractPushSubscriptionService } from "../ports/driving/push-subscription.service.port";
import { toPushSubscriptionResponse } from "./mappers/push-subscription.mapper";
import { AbstractPushSubscriptionRepository } from "../ports/driven/push-subscription.repository.port";

@Injectable()
export class PushSubscriptionService extends AbstractPushSubscriptionService {
  private readonly logger = new Logger(PushSubscriptionService.name);
  private readonly vapidConfigured: boolean;

  constructor(private readonly subscriptions: AbstractPushSubscriptionRepository) {
    super();
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT ?? "mailto:contact@planwise.fr";

    if (publicKey && privateKey) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.vapidConfigured = true;
    } else {
      this.logger.warn("VAPID keys not configured — push notifications disabled");
      this.vapidConfigured = false;
    }
  }

  async register(
    userId: string,
    organizationId: string,
    endpoint: string,
    p256dh: string,
    auth: string,
  ): Promise<PushSubscriptionResponse> {
    const doc = await this.subscriptions.findOneAndUpdate(
      { endpoint },
      { $set: { userId, organizationId, p256dh, auth } },
      { upsert: true },
    );
    return toPushSubscriptionResponse(doc!);
  }

  async unregister(userId: string, endpoint: string): Promise<{ deleted: boolean }> {
    const deletedCount = await this.subscriptions.deleteOne({ userId, endpoint });
    return { deleted: deletedCount > 0 };
  }

  async listForUser(userId: string, organizationId: string): Promise<PushSubscriptionResponse[]> {
    const docs = await this.subscriptions.find({ userId, organizationId });
    return docs.map((d) => toPushSubscriptionResponse(d));
  }

  async sendPushToUser(
    userId: string,
    organizationId: string,
    payload: { title: string; body: string; url?: string },
  ): Promise<{ sent: number; failed: number }> {
    if (!this.vapidConfigured) {
      this.logger.debug("Push skipped (VAPID not configured)");
      return { sent: 0, failed: 0 };
    }

    const subscriptions = await this.subscriptions.find({ userId, organizationId });

    let sent = 0;
    let failed = 0;
    const staleEndpoints: string[] = [];

    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify({
            title: payload.title,
            body: payload.body,
            url: payload.url,
            icon: "/icons/icon-192x192.png",
            badge: "/icons/icon-72x72.png",
          }),
          { TTL: 3600 },
        );
        sent++;
      } catch (err: unknown) {
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          staleEndpoints.push(sub.endpoint);
        }
        failed++;
        this.logger.warn(`Push failed for endpoint ${sub.endpoint}`, (err as Error).message);
      }
    }

    if (staleEndpoints.length > 0) {
      await this.subscriptions.deleteMany({ endpoint: { $in: staleEndpoints } });
      this.logger.log(`Cleaned ${staleEndpoints.length} stale push subscriptions`);
    }

    return { sent, failed };
  }
}
