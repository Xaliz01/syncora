import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { ExportsController } from "./driving/http/exports.controller";
import { AbstractExportsGatewayService } from "./ports/driving/exports.gateway.service.port";
import { ExportsGatewayService } from "./domain/exports.gateway.service";
import { ExportsService } from "./domain/exports.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { CasesModule } from "../cases/cases.module";
import { CustomersDomainModule } from "../customers/customers.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { UsersModule } from "../users/users.module";
import { IntegrationsDomainModule } from "../integrations/integrations.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 60000, maxRedirects: 0 }),
    SubscriptionsModule,
    CasesModule,
    CustomersDomainModule,
    TechniciansDomainModule,
    UsersModule,
    IntegrationsDomainModule,
    PermissionsModule,
  ],
  controllers: httpControllers([ExportsController]),
  providers: [
    ExportsService,
    { provide: AbstractExportsGatewayService, useClass: ExportsGatewayService },
    RequirePermissionGuard,
  ],
})
export class ExportsModule {}
