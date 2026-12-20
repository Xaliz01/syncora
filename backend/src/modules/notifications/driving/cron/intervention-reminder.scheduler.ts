import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import type {
  InterventionResponse,
  NotificationPreferencesData,
  ReminderLeadTime,
} from "@planwise/shared";
import {
  buildDefaultNotificationPreferences,
  getEnabledChannels,
  withNotificationOrganizationId,
} from "@planwise/shared";
import type { NotificationPreferencesDocument } from "../../driven/persistence/notification-preferences.schema";
import type { NotificationDocument } from "../../driven/persistence/notification.schema";
import type { SentReminderDocument } from "../../driven/persistence/sent-reminder.schema";
import { AbstractPushSubscriptionService } from "../../ports/driving/push-subscription.service.port";
import { AbstractEmailService } from "../../ports/driving/email.service.port";
import { CronRunRecorder } from "../../domain/cron-run.recorder";
import { AbstractInterventionsService } from "../../../cases/ports/driving/interventions.service.port";
import { AbstractTechniciansService } from "../../../technicians/ports/driving/technicians.service.port";
import { AbstractUsersService } from "../../../users/ports/driving/users.service.port";
import { SubscriptionsService } from "../../../subscriptions/domain/subscriptions.service";
const JOB_KEY = "notifications.intervention-reminders";

@Injectable()
export class InterventionReminderScheduler {
  private readonly logger = new Logger(InterventionReminderScheduler.name);

  constructor(
    @InjectModel("NotificationPreferences", "notifications")
    private readonly preferencesModel: Model<NotificationPreferencesDocument>,
    @InjectModel("Notification", "notifications")
    private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel("SentReminder", "notifications")
    private readonly sentReminderModel: Model<SentReminderDocument>,
    private readonly pushService: AbstractPushSubscriptionService,
    private readonly emailService: AbstractEmailService,
    private readonly interventions: AbstractInterventionsService,
    private readonly technicians: AbstractTechniciansService,
    private readonly users: AbstractUsersService,
    private readonly subscriptions: SubscriptionsService,
    private readonly cronRunRecorder: CronRunRecorder,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async checkUpcomingInterventions(): Promise<void> {
    const runId = await this.cronRunRecorder.start(JOB_KEY);
    let processed = 0;
    let succeeded = 0;
    let skipped = 0;

    try {
      const allPrefs = await this.preferencesModel.find({}).exec();
      const prefsMap = new Map<string, NotificationPreferencesData>();
      for (const p of allPrefs) {
        prefsMap.set(`${p.userId}:${p.organizationId}`, p.preferences);
      }

      const leadTimes: ReminderLeadTime[] = [15, 30, 60, 120, 1440];
      const maxLeadMinutes = Math.max(...leadTimes);

      const now = new Date();
      const windowEnd = new Date(now.getTime() + maxLeadMinutes * 60 * 1000);

      const interventions = await this.fetchUpcomingInterventions(
        now.toISOString(),
        windowEnd.toISOString(),
      );
      processed = interventions.length;

      const accessByOrganization = new Map<string, boolean>();

      for (const intervention of interventions) {
        if (!intervention.scheduledStart || !intervention.assigneeId) {
          skipped += 1;
          continue;
        }

        const orgId = intervention.organizationId;
        let hasAccess = accessByOrganization.get(orgId);
        if (hasAccess === undefined) {
          hasAccess = await this.organizationHasActiveSubscription(orgId);
          accessByOrganization.set(orgId, hasAccess);
        }
        if (!hasAccess) {
          skipped += 1;
          continue;
        }

        const scheduledStart = new Date(intervention.scheduledStart);
        const minutesUntilStart = (scheduledStart.getTime() - now.getTime()) / (60 * 1000);

        const userId = await this.resolveNotificationUserId(orgId, intervention.assigneeId);
        if (!userId) {
          skipped += 1;
          continue;
        }
        const userPrefs =
          prefsMap.get(`${userId}:${orgId}`) ?? buildDefaultNotificationPreferences();

        const userLeadTime = userPrefs.reminderLeadTime ?? 30;

        if (minutesUntilStart <= userLeadTime && minutesUntilStart > 0) {
          const alreadySent = await this.hasReminderBeenSent(intervention.id, userId, userLeadTime);
          if (alreadySent) {
            skipped += 1;
            continue;
          }

          const channels = getEnabledChannels(userPrefs, "intervention_reminder");

          if (channels.includes("in_app")) {
            await this.createReminderNotification(intervention, userId, orgId);
          }

          if (channels.includes("push")) {
            const title = "Rappel intervention";
            const body = intervention.title
              ? `Intervention « ${intervention.title} » dans ${Math.round(minutesUntilStart)} min`
              : `Intervention dans ${Math.round(minutesUntilStart)} min`;
            const deepLink = withNotificationOrganizationId(
              intervention.caseId ? `/cases/${intervention.caseId}` : "/my-day",
              orgId,
            );
            await this.pushService.sendPushToUser(userId, orgId, {
              title,
              body,
              url: deepLink,
            });
          }

          if (channels.includes("email")) {
            const emailBody = intervention.title
              ? `Intervention « ${intervention.title} » prévue dans ${Math.round(minutesUntilStart)} minutes.`
              : `Vous avez une intervention prévue dans ${Math.round(minutesUntilStart)} minutes.`;
            const userEmail = await this.resolveUserEmail(userId);
            if (userEmail) {
              await this.emailService.sendNotificationEmail(
                userEmail,
                "Rappel intervention",
                emailBody,
                withNotificationOrganizationId(
                  intervention.caseId ? `/cases/${intervention.caseId}` : "/my-day",
                  orgId,
                ),
              );
            }
          }

          await this.markReminderSent(intervention.id, userId, userLeadTime);
          succeeded += 1;
          this.logger.log(`Reminder sent for intervention ${intervention.id} to user ${userId}`);
        } else {
          skipped += 1;
        }
      }

      await this.cronRunRecorder.finish(runId, {
        status: "ok",
        stats: { processed, succeeded, skipped },
      });
    } catch (err) {
      const message = (err as Error).message;
      this.logger.warn("Reminder check failed", message);
      await this.cronRunRecorder.finish(runId, {
        status: "error",
        stats: { processed, succeeded, skipped },
        errorMessage: message,
      });
    }
  }

  private async resolveNotificationUserId(
    organizationId: string,
    assigneeId: string,
  ): Promise<string | null> {
    try {
      const technician = await this.technicians.getTechnician(organizationId, assigneeId);
      return technician.userId?.trim() || null;
    } catch {
      // assigneeId may be a legacy user id
    }

    try {
      const byUser = await this.technicians.findByUserId(organizationId, assigneeId);
      if (byUser) return assigneeId;
    } catch {
      // ignore
    }

    return assigneeId;
  }

  private async hasReminderBeenSent(
    interventionId: string,
    userId: string,
    leadTime: number,
  ): Promise<boolean> {
    const existing = await this.sentReminderModel
      .findOne({ interventionId, userId, leadTime })
      .lean()
      .exec();
    return !!existing;
  }

  private async markReminderSent(
    interventionId: string,
    userId: string,
    leadTime: number,
  ): Promise<void> {
    await this.sentReminderModel
      .updateOne(
        { interventionId, userId, leadTime },
        { $setOnInsert: { interventionId, userId, leadTime } },
        { upsert: true },
      )
      .exec();
  }

  private async organizationHasActiveSubscription(organizationId: string): Promise<boolean> {
    try {
      const subscription = await this.subscriptions.getByOrganization(organizationId);
      return subscription.hasAccess;
    } catch (err) {
      this.logger.debug(
        `Reminder skipped for organization ${organizationId} (subscription check failed)`,
        (err as Error).message,
      );
      return false;
    }
  }

  private async fetchUpcomingInterventions(
    from: string,
    to: string,
  ): Promise<InterventionResponse[]> {
    try {
      return await this.interventions.listUpcomingInterventions(from, to);
    } catch {
      this.logger.debug("Could not fetch upcoming interventions");
      return [];
    }
  }

  private async createReminderNotification(
    intervention: InterventionResponse,
    userId: string,
    organizationId: string,
  ): Promise<void> {
    await this.notificationModel.create({
      organizationId,
      userId,
      actorId: "system",
      actorName: "Planwise",
      entityType: "intervention",
      entityId: intervention.id,
      entityLabel: intervention.title,
      action: "updated",
      relatedEntityType: intervention.caseId ? "case" : undefined,
      relatedEntityId: intervention.caseId,
      detail: "Rappel : intervention imminente",
      read: false,
    });
  }

  private async resolveUserEmail(userId: string): Promise<string | null> {
    try {
      const user = await this.users.findById(userId);
      return user?.email ?? null;
    } catch {
      return null;
    }
  }
}
