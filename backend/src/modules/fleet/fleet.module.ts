import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { VehicleSchema } from "./driven/persistence/vehicle.schema";
import { AbstractFleetService } from "./ports/driving/fleet.service.port";
import { FleetService } from "./domain/fleet.service";

@Module({
  imports: [MongooseModule.forFeature([{ name: "Vehicle", schema: VehicleSchema }], "fleet")],
  providers: [{ provide: AbstractFleetService, useClass: FleetService }],
  exports: [AbstractFleetService],
})
export class FleetDomainModule {}
