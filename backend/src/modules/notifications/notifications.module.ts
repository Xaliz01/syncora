import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { NotificationSchema } from "./driven/persistence/notification.schema";
import { NotificationPreferencesSchema } from "./driven/persistence/notification-preferences.schema";
import { PushSubscriptionSchema } from "./driven/persistence/push-subscription.schema";
import { SentReminderSchema } from "./driven/persistence/sent-reminder.schema";
import { CronRunSchema } from "./driven/persistence/cron-run.schema";
import { AbstractNotificationsService } from "./ports/driving/notifications.service.port";
import { NotificationsService } from "./domain/notifications.service";
import { AbstractNotificationPreferencesService } from "./ports/driving/notification-preferences.service.port";
import { NotificationPreferencesService } from "./domain/notification-preferences.service";
import { AbstractPushSubscriptionService } from "./ports/driving/push-subscription.service.port";
import { PushSubscriptionService } from "./domain/push-subscription.service";
import { AbstractEmailService } from "./ports/driving/email.service.port";
import { EmailService } from "./domain/email.service";
import { CronRunRecorder } from "./domain/cron-run.recorder";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "Notification", schema: NotificationSchema },
        { name: "NotificationPreferences", schema: NotificationPreferencesSchema },
        { name: "PushSubscription", schema: PushSubscriptionSchema },
        { name: "SentReminder", schema: SentReminderSchema },
        { name: "CronRun", schema: CronRunSchema },
      ],
      "notifications",
    ),
  ],
  providers: [
    { provide: AbstractNotificationsService, useClass: NotificationsService },
    {
      provide: AbstractNotificationPreferencesService,
      useClass: NotificationPreferencesService,
    },
    { provide: AbstractPushSubscriptionService, useClass: PushSubscriptionService },
    { provide: AbstractEmailService, useClass: EmailService },
    CronRunRecorder,
  ],
  exports: [
    MongooseModule,
    AbstractNotificationsService,
    AbstractNotificationPreferencesService,
    AbstractPushSubscriptionService,
    AbstractEmailService,
    CronRunRecorder,
  ],
})
export class NotificationsDomainModule {}
