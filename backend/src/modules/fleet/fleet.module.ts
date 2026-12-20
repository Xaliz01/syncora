import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { VehicleSchema } from "./driven/persistence/vehicle.schema";
import { AbstractFleetService } from "./ports/driving/fleet.service.port";
import { FleetService } from "./domain/fleet.service";
import { AbstractVehicleRepository } from "./ports/driven/vehicle.repository.port";
import { MongoVehicleRepository } from "./driven/persistence/vehicle.mongo.repository";
import { AbstractFleetGatewayService } from "./ports/driving/fleet.gateway.service.port";
import { FleetGatewayService } from "./domain/fleet.gateway.service";

@Module({
  imports: [MongooseModule.forFeature([{ name: "Vehicle", schema: VehicleSchema }], "fleet")],
  providers: [
    { provide: AbstractVehicleRepository, useClass: MongoVehicleRepository },
    { provide: AbstractFleetService, useClass: FleetService },
    { provide: AbstractFleetGatewayService, useClass: FleetGatewayService },
  ],
  exports: [AbstractFleetService, AbstractFleetGatewayService],
})
export class FleetModule {}
