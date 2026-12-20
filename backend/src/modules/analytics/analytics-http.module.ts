import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AnalyticsGatewayController } from "./driving/http/analytics.controller";
import { AnalyticsModule } from "./analytics.module";

@Module({
  imports: [AnalyticsModule],
  controllers: httpControllers([AnalyticsGatewayController]),
})
export class AnalyticsHttpModule {}
