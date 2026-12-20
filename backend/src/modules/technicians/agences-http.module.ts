import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AgencesGatewayController } from "./driving/http/agences.controller";
import { AbstractAgencesGatewayService } from "./ports/driving/agences.gateway.service.port";
import { AgencesGatewayService } from "./domain/agences.gateway.service";
import { TechniciansDomainModule } from "./technicians.module";

@Module({
  imports: [TechniciansDomainModule],
  controllers: httpControllers([AgencesGatewayController]),
  providers: [{ provide: AbstractAgencesGatewayService, useClass: AgencesGatewayService }],
})
export class AgencesModule {}
