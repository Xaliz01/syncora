import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AnalyticsGatewayController } from "./driving/http/analytics.controller";
import { AbstractAnalyticsGatewayService } from "./ports/driving/analytics.gateway.service.port";
import { AnalyticsGatewayService } from "./domain/analytics.gateway.service";
import { OrganizationsDomainModule } from "../organizations/organizations.module";

@Module({
  imports: [OrganizationsDomainModule],
  controllers: httpControllers([AnalyticsGatewayController]),
  providers: [{ provide: AbstractAnalyticsGatewayService, useClass: AnalyticsGatewayService }],
  exports: [AbstractAnalyticsGatewayService],
})
export class AnalyticsModule {}
