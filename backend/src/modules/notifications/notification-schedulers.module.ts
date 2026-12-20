import { Module } from "@nestjs/common";
import { InterventionReminderScheduler } from "./driving/cron/intervention-reminder.scheduler";
import { MaintenanceVisitReminderScheduler } from "./driving/cron/maintenance-visit-reminder.scheduler";
import { NotificationsDomainModule } from "./notifications.module";
import { CasesModule } from "../cases/cases.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { UsersModule } from "../users/users.module";
import { SubscriptionsDomainModule } from "../subscriptions/subscriptions.module";

/** Schedulers isolés de NotificationsDomainModule pour éviter un cycle avec CasesModule. */
@Module({
  imports: [
    NotificationsDomainModule,
    CasesModule,
    TechniciansDomainModule,
    UsersModule,
    SubscriptionsDomainModule,
  ],
  providers: [InterventionReminderScheduler, MaintenanceVisitReminderScheduler],
})
export class NotificationSchedulersModule {}
