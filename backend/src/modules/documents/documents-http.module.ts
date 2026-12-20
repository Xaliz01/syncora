import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { DocumentsController } from "./driving/http/documents.controller";
import { AbstractDocumentsGatewayService } from "./ports/driving/documents.gateway.service.port";
import { DocumentsGatewayService } from "./domain/documents.gateway.service";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { DocumentsModule } from "./documents.module";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers.module";
import { FleetModule } from "../fleet/fleet.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [
    SubscriptionsModule,
    DocumentsModule,
    CasesModule,
    CustomersModule,
    FleetModule,
    TechniciansModule,
    OrganizationsModule,
    PermissionsModule,
  ],
  controllers: httpControllers([DocumentsController]),
  providers: [{ provide: AbstractDocumentsGatewayService, useClass: DocumentsGatewayService }],
})
export class DocumentsHttpModule {}
