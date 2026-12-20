import { Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ScheduleModule } from "@nestjs/schedule";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { provideHttpAccessLogInterceptor } from "@planwise/shared/nest";
import { AppController } from "./shared/driving/http/app.controller";
import { AbstractAppService } from "./shared/ports/driving/app.service.port";
import { AppService } from "./shared/domain/app.service";
import { NotifyInterceptor } from "./shared/driving/http/notify.interceptor";
import { AppVersionInterceptor } from "./shared/driving/http/app-version.interceptor";
import { AnalyticsModule } from "./modules/analytics/analytics-http.module";
import { AuthModule } from "./modules/auth/auth-http.module";
import { AccountModule } from "./modules/account/account-http.module";
import { AdminModule } from "./modules/admin/admin-http.module";
import { FleetModule } from "./modules/fleet/fleet-http.module";
import { TechniciansModule } from "./modules/technicians/technicians-http.module";
import { TeamsModule } from "./modules/technicians/teams-http.module";
import { AgencesModule } from "./modules/technicians/agences-http.module";
import { CasesModule } from "./modules/cases/cases.module";
import { StockModule } from "./modules/stock/stock-http.module";
import { SearchModule } from "./modules/search/search-http.module";
import { SubscriptionsModule } from "./modules/subscriptions/subscriptions-http.module";
import { OrganizationsModule } from "./modules/organizations/organizations-http.module";
import { NotificationsModule } from "./modules/notifications/notifications-http.module";
import { DocumentsModule } from "./modules/documents/documents-http.module";
import { ExportsModule } from "./modules/exports/exports-http.module";
import { IntegrationsModule } from "./modules/integrations/integrations-http.module";
import { BillingModule } from "./modules/billing/billing-http.module";
import { GatewayHttpModule } from "./shared/shared.module";
import { TrialTestDataModule } from "./modules/trial-test-data/trial-test-data-http.module";
import { DataImportModule } from "./modules/data-import/data-import-http.module";
import { PlatformModule } from "./modules/platform/platform-http.module";
import { AssistantModule } from "./modules/assistant/assistant-http.module";
import { AiCopilotModule } from "./modules/ai-copilot/ai-copilot-http.module";
import { DatabaseModule } from "./shared/driven/mongo/database.module";
import { PermissionsModule } from "./modules/permissions/permissions.module";
import { TechniciansDomainModule } from "./modules/technicians/technicians.module";
import { CustomersDomainModule } from "./modules/customers/customers.module";
import { UsersModule } from "./modules/users/users.module";
import { FleetDomainModule } from "./modules/fleet/fleet.module";
import { DocumentsDomainModule } from "./modules/documents/documents.module";
import { OrganizationsDomainModule } from "./modules/organizations/organizations.module";
import { StockDomainModule } from "./modules/stock/stock.module";
import { BillingDomainModule } from "./modules/billing/billing.module";
import { SubscriptionsDomainModule } from "./modules/subscriptions/subscriptions.module";
import { NotificationsDomainModule } from "./modules/notifications/notifications.module";
import { NotificationSchedulersModule } from "./modules/notifications/notification-schedulers.module";
import { runsNotificationCrons } from "./process-role";

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    DatabaseModule,
    GatewayHttpModule,
    AnalyticsModule,
    AuthModule,
    AccountModule,
    OrganizationsModule,
    AdminModule,
    PlatformModule,
    AssistantModule,
    AiCopilotModule,
    FleetModule,
    TechniciansModule,
    TeamsModule,
    AgencesModule,
    CasesModule,
    StockModule,
    SearchModule,
    SubscriptionsModule,
    NotificationsModule,
    DocumentsModule,
    ExportsModule,
    IntegrationsModule,
    BillingModule,
    PermissionsModule,
    UsersModule,
    TechniciansDomainModule,
    CustomersDomainModule,
    FleetDomainModule,
    DocumentsDomainModule,
    OrganizationsDomainModule,
    StockDomainModule,
    BillingDomainModule,
    SubscriptionsDomainModule,
    NotificationsDomainModule,
    ...(runsNotificationCrons() ? [NotificationSchedulersModule] : []),
    TrialTestDataModule,
    DataImportModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: AbstractAppService, useClass: AppService },
    { provide: APP_INTERCEPTOR, useClass: AppVersionInterceptor },
    { provide: APP_INTERCEPTOR, useClass: NotifyInterceptor },
    provideHttpAccessLogInterceptor(),
  ],
})
export class AppModule {}
