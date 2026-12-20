import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { AssistantController } from "./driving/http/assistant.controller";
import { AbstractAssistantService } from "./ports/driving/assistant.service.port";
import { AssistantService } from "./domain/assistant.service";
import { AssistantLlmClient } from "./driven/llm/llm.client";

@Module({
  imports: [HttpModule.register({ timeout: 50_000, maxRedirects: 0 })],
  controllers: httpControllers([AssistantController]),
  providers: [
    AssistantLlmClient,
    { provide: AbstractAssistantService, useClass: AssistantService },
  ],
})
export class AssistantModule {}
