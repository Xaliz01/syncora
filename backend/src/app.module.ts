import { Module } from "@nestjs/common";
import { AnalyticsHttpModule } from "./modules/analytics/analytics-http.module";
import { AuthHttpModule } from "./modules/auth/auth-http.module";
import { AccountHttpModule } from "./modules/account/account-http.module";
import { AdminHttpModule } from "./modules/admin/admin-http.module";
import { FleetHttpModule } from "./modules/fleet/fleet-http.module";
import { TechniciansHttpModule } from "./modules/technicians/technicians-http.module";
import { TeamsHttpModule } from "./modules/technicians/teams-http.module";
import { AgencesHttpModule } from "./modules/technicians/agences-http.module";
import { CasesHttpModule } from "./modules/cases/cases-http.module";
import { StockHttpModule } from "./modules/stock/stock-http.module";
import { SearchHttpModule } from "./modules/search/search-http.module";
import { SubscriptionsHttpModule } from "./modules/subscriptions/subscriptions-http.module";
import { OrganizationsHttpModule } from "./modules/organizations/organizations-http.module";
import { NotificationsHttpModule } from "./modules/notifications/notifications-http.module";
import { DocumentsHttpModule } from "./modules/documents/documents-http.module";
import { ExportsHttpModule } from "./modules/exports/exports-http.module";
import { IntegrationsHttpModule } from "./modules/integrations/integrations-http.module";
import { BillingHttpModule } from "./modules/billing/billing-http.module";
import { TrialTestDataHttpModule } from "./modules/trial-test-data/trial-test-data-http.module";
import { DataImportHttpModule } from "./modules/data-import/data-import-http.module";
import { PlatformHttpModule } from "./modules/platform/platform-http.module";
import { AssistantHttpModule } from "./modules/assistant/assistant-http.module";
import { AiCopilotHttpModule } from "./modules/ai-copilot/ai-copilot-http.module";
import { CustomersHttpModule } from "./modules/customers/customers-http.module";
import { OrderGiversHttpModule } from "./modules/customers/order-givers-http.module";
import { SharedModule } from "./shared/shared.module";

@Module({
  imports: [
    SharedModule,
    AnalyticsHttpModule,
    AuthHttpModule,
    AccountHttpModule,
    OrganizationsHttpModule,
    AdminHttpModule,
    PlatformHttpModule,
    AssistantHttpModule,
    AiCopilotHttpModule,
    FleetHttpModule,
    TechniciansHttpModule,
    TeamsHttpModule,
    AgencesHttpModule,
    CasesHttpModule,
    StockHttpModule,
    SearchHttpModule,
    SubscriptionsHttpModule,
    NotificationsHttpModule,
    DocumentsHttpModule,
    ExportsHttpModule,
    IntegrationsHttpModule,
    BillingHttpModule,
    CustomersHttpModule,
    OrderGiversHttpModule,
    TrialTestDataHttpModule,
    DataImportHttpModule,
  ],
})
export class AppModule {}
