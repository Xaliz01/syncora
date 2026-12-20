import { Module } from "@nestjs/common";
import { httpControllers } from "../../process-role";
import { AiCopilotController } from "./driving/http/ai-copilot.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { AiCopilotModule } from "./ai-copilot.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [AiCopilotModule, SubscriptionsModule],
  controllers: httpControllers([AiCopilotController]),
  providers: [RequirePermissionGuard],
})
export class AiCopilotHttpModule {}
