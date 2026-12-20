import { Module } from "@nestjs/common";
import { InterventionReminderScheduler } from "./driving/cron/intervention-reminder.scheduler";
import { MaintenanceVisitReminderScheduler } from "./driving/cron/maintenance-visit-reminder.scheduler";
import { NotificationsModule } from "./notifications.module";
import { CasesModule } from "../cases/cases.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { UsersModule } from "../users/users.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

/** Schedulers isolés de NotificationsModule pour éviter un cycle avec CasesModule. */
@Module({
  imports: [NotificationsModule, CasesModule, TechniciansModule, UsersModule, SubscriptionsModule],
  providers: [InterventionReminderScheduler, MaintenanceVisitReminderScheduler],
})
export class NotificationSchedulersModule {}
