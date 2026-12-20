import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractVehicleRepository } from "../../ports/driven/vehicle.repository.port";
import type { VehicleRecord } from "../../ports/driven/vehicle.record";
import type { VehicleDocument } from "./vehicle.schema";

@Injectable()
export class MongoVehicleRepository
  extends MongoCollectionRepository<VehicleRecord>
  implements AbstractVehicleRepository
{
  constructor(@InjectModel("Vehicle", "fleet") vehicleModel: Model<VehicleDocument>) {
    super(vehicleModel);
  }
}
