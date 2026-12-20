import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { TeamsGatewayController } from "./driving/http/teams.controller";
import { AbstractTeamsGatewayService } from "./ports/driving/teams.gateway.service.port";
import { TeamsGatewayService } from "./domain/teams.gateway.service";
import { TechniciansModule } from "./technicians.module";

@Module({
  imports: [TechniciansModule],
  controllers: httpControllers([TeamsGatewayController]),
  providers: [{ provide: AbstractTeamsGatewayService, useClass: TeamsGatewayService }],
})
export class TeamsHttpModule {}
