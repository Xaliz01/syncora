import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { AbstractAiCopilotService } from "./ports/driving/ai-copilot.service.port";
import { AiCopilotService } from "./domain/ai-copilot.service";
import { AbstractAiQuotaService } from "./ports/driving/ai-quota.service.port";
import { AiQuotaService } from "./domain/ai-quota.service";
import { AssistantLlmClient } from "../assistant/driven/llm/llm.client";
import { BillingModule } from "../billing/billing.module";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { OrganizationsModule } from "../organizations/organizations.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 50_000, maxRedirects: 0 }),
    OrganizationsModule,
    BillingModule,
    CasesModule,
    CustomersModule,
    PermissionsModule,
    SubscriptionsModule,
  ],
  providers: [
    AssistantLlmClient,
    { provide: AbstractAiQuotaService, useClass: AiQuotaService },
    { provide: AbstractAiCopilotService, useClass: AiCopilotService },
  ],
  exports: [AbstractAiQuotaService, AbstractAiCopilotService],
})
export class AiCopilotModule {}
