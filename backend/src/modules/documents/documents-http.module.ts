import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { DocumentsController } from "./driving/http/documents.controller";
import { AbstractDocumentsGatewayService } from "./ports/driving/documents.gateway.service.port";
import { DocumentsGatewayService } from "./domain/documents.gateway.service";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { DocumentsDomainModule } from "./documents.module";
import { CasesModule } from "../cases/cases.module";
import { CustomersDomainModule } from "../customers/customers.module";
import { FleetDomainModule } from "../fleet/fleet.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { OrganizationsDomainModule } from "../organizations/organizations.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [
    SubscriptionsModule,
    DocumentsDomainModule,
    CasesModule,
    CustomersDomainModule,
    FleetDomainModule,
    TechniciansDomainModule,
    OrganizationsDomainModule,
    PermissionsModule,
  ],
  controllers: httpControllers([DocumentsController]),
  providers: [{ provide: AbstractDocumentsGatewayService, useClass: DocumentsGatewayService }],
})
export class DocumentsModule {}
