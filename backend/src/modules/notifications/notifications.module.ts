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
import { AbstractCronRunRepository } from "./ports/driven/cron-run.repository.port";
import { MongoCronRunRepository } from "./driven/persistence/cron-run.mongo.repository";
import { AbstractNotificationPreferencesRepository } from "./ports/driven/notification-preferences.repository.port";
import { MongoNotificationPreferencesRepository } from "./driven/persistence/notification-preferences.mongo.repository";
import { AbstractNotificationRepository } from "./ports/driven/notification.repository.port";
import { MongoNotificationRepository } from "./driven/persistence/notification.mongo.repository";
import { AbstractPushSubscriptionRepository } from "./ports/driven/push-subscription.repository.port";
import { MongoPushSubscriptionRepository } from "./driven/persistence/push-subscription.mongo.repository";
import { AbstractSentReminderRepository } from "./ports/driven/sent-reminder.repository.port";
import { MongoSentReminderRepository } from "./driven/persistence/sent-reminder.mongo.repository";
import { AbstractNotificationsGatewayService } from "./ports/driving/notifications.gateway.service.port";
import { NotificationsGatewayService } from "./domain/notifications.gateway.service";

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
    { provide: AbstractCronRunRepository, useClass: MongoCronRunRepository },
    {
      provide: AbstractNotificationPreferencesRepository,
      useClass: MongoNotificationPreferencesRepository,
    },
    { provide: AbstractNotificationRepository, useClass: MongoNotificationRepository },
    { provide: AbstractPushSubscriptionRepository, useClass: MongoPushSubscriptionRepository },
    { provide: AbstractSentReminderRepository, useClass: MongoSentReminderRepository },
    { provide: AbstractNotificationsService, useClass: NotificationsService },
    {
      provide: AbstractNotificationPreferencesService,
      useClass: NotificationPreferencesService,
    },
    { provide: AbstractPushSubscriptionService, useClass: PushSubscriptionService },
    { provide: AbstractEmailService, useClass: EmailService },
    { provide: AbstractNotificationsGatewayService, useClass: NotificationsGatewayService },
    CronRunRecorder,
  ],
  exports: [
    AbstractNotificationsService,
    AbstractNotificationPreferencesService,
    AbstractPushSubscriptionService,
    AbstractEmailService,
    AbstractNotificationsGatewayService,
    CronRunRecorder,
    AbstractNotificationPreferencesRepository,
    AbstractNotificationRepository,
    AbstractSentReminderRepository,
  ],
})
export class NotificationsModule {}
