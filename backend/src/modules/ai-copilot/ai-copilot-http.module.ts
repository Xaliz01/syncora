import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { MongooseModule } from "@nestjs/mongoose";
import { httpControllers } from "../../process-role";
import { AiCopilotController } from "./driving/http/ai-copilot.controller";
import { AbstractAiCopilotService } from "./ports/driving/ai-copilot.service.port";
import { AiCopilotService } from "./domain/ai-copilot.service";
import { AbstractAiQuotaService } from "./ports/driving/ai-quota.service.port";
import { AiQuotaService } from "./domain/ai-quota.service";
import { AssistantLlmClient } from "../assistant/driven/llm/llm.client";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { BillingModule } from "../billing/billing-http.module";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers-http.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { AiQuotaCounterSchema } from "../organizations/driven/persistence/ai-quota-counter.schema";
import { CopilotSessionSchema } from "../organizations/driven/persistence/copilot-session.schema";

@Module({
  imports: [
    HttpModule.register({ timeout: 50_000, maxRedirects: 0 }),
    MongooseModule.forFeature(
      [
        { name: "AiQuotaCounter", schema: AiQuotaCounterSchema },
        { name: "CopilotSession", schema: CopilotSessionSchema },
      ],
      "organizations",
    ),
    BillingModule,
    CasesModule,
    CustomersModule,
    PermissionsModule,
    SubscriptionsModule,
  ],
  controllers: httpControllers([AiCopilotController]),
  providers: [
    AssistantLlmClient,
    RequirePermissionGuard,
    { provide: AbstractAiQuotaService, useClass: AiQuotaService },
    { provide: AbstractAiCopilotService, useClass: AiCopilotService },
  ],
})
export class AiCopilotModule {}
