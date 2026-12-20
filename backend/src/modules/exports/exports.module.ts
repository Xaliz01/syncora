import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { AbstractExportsGatewayService } from "./ports/driving/exports.gateway.service.port";
import { ExportsGatewayService } from "./domain/exports.gateway.service";
import { ExportsService } from "./domain/exports.service";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { UsersModule } from "../users/users.module";
import { IntegrationsModule } from "../integrations/integrations.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 60000, maxRedirects: 0 }),
    SubscriptionsModule,
    CasesModule,
    CustomersModule,
    TechniciansModule,
    UsersModule,
    IntegrationsModule,
    PermissionsModule,
  ],
  providers: [
    ExportsService,
    { provide: AbstractExportsGatewayService, useClass: ExportsGatewayService },
  ],
  exports: [AbstractExportsGatewayService, ExportsService],
})
export class ExportsModule {}
