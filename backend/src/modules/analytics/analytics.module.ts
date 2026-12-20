import { Module } from "@nestjs/common";
import { AbstractAnalyticsGatewayService } from "./ports/driving/analytics.gateway.service.port";
import { AnalyticsGatewayService } from "./domain/analytics.gateway.service";
import { OrganizationsModule } from "../organizations/organizations.module";

@Module({
  imports: [OrganizationsModule],
  providers: [{ provide: AbstractAnalyticsGatewayService, useClass: AnalyticsGatewayService }],
  exports: [AbstractAnalyticsGatewayService],
})
export class AnalyticsModule {}
