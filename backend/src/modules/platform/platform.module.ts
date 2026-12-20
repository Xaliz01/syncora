import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { AbstractPlatformService } from "./ports/driving/platform.service.port";
import { AbstractPlatformAuthService } from "./ports/driving/platform-auth.service.port";
import { AbstractPlatformDashboardService } from "./ports/driving/platform-dashboard.service.port";
import { AbstractPlatformDirectoryService } from "./ports/driving/platform-directory.service.port";
import { AbstractPlatformEmailTemplatesService } from "./ports/driving/platform-email-templates.service.port";
import { AbstractPlatformIntegrationsCronsService } from "./ports/driving/platform-integrations-crons.service.port";
import { AbstractPlatformOrgLookupService } from "./ports/driving/platform-org-lookup.service.port";
import { AbstractPlatformProspectsService } from "./ports/driving/platform-prospects.service.port";
import { AbstractPrometheusOpsHealthService } from "./ports/driving/prometheus-ops-health.service.port";
import { PlatformService } from "./domain/platform.service";
import { PlatformAuthService } from "./domain/platform-auth.service";
import { PlatformDashboardService } from "./domain/platform-dashboard.service";
import { PlatformDirectoryService } from "./domain/platform-directory.service";
import { PlatformEmailTemplatesService } from "./domain/platform-email-templates.service";
import { PlatformIntegrationsCronsService } from "./domain/platform-integrations-crons.service";
import { PlatformOrgLookupService } from "./domain/platform-org-lookup.service";
import { PlatformProspectsService } from "./domain/platform-prospects.service";
import { PrometheusOpsHealthService } from "./domain/prometheus-ops-health.service";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { AnalyticsModule } from "../analytics/analytics.module";
import { UsersModule } from "../users/users.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { IntegrationsModule } from "../integrations/integrations.module";
import { CasesModule } from "../cases/cases.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 10000, maxRedirects: 0 }),
    SubscriptionsModule,
    AnalyticsModule,
    UsersModule,
    OrganizationsModule,
    PermissionsModule,
    NotificationsModule,
    IntegrationsModule,
    CasesModule,
  ],
  providers: [
    { provide: AbstractPrometheusOpsHealthService, useClass: PrometheusOpsHealthService },
    { provide: AbstractPlatformOrgLookupService, useClass: PlatformOrgLookupService },
    { provide: AbstractPlatformAuthService, useClass: PlatformAuthService },
    { provide: AbstractPlatformDirectoryService, useClass: PlatformDirectoryService },
    {
      provide: AbstractPlatformIntegrationsCronsService,
      useClass: PlatformIntegrationsCronsService,
    },
    { provide: AbstractPlatformDashboardService, useClass: PlatformDashboardService },
    { provide: AbstractPlatformEmailTemplatesService, useClass: PlatformEmailTemplatesService },
    { provide: AbstractPlatformProspectsService, useClass: PlatformProspectsService },
    { provide: AbstractPlatformService, useClass: PlatformService },
  ],
  exports: [
    AbstractPrometheusOpsHealthService,
    AbstractPlatformOrgLookupService,
    AbstractPlatformAuthService,
    AbstractPlatformDirectoryService,
    AbstractPlatformIntegrationsCronsService,
    AbstractPlatformDashboardService,
    AbstractPlatformEmailTemplatesService,
    AbstractPlatformProspectsService,
    AbstractPlatformService,
  ],
})
export class PlatformModule {}
