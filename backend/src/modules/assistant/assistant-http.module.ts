import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AssistantController } from "./driving/http/assistant.controller";
import { AssistantModule } from "./assistant.module";

@Module({
  imports: [AssistantModule],
  controllers: httpControllers([AssistantController]),
})
export class AssistantHttpModule {}
