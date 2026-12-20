import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractMaintenanceContractRepository } from "../../ports/driven/maintenance-contract.repository.port";
import type { MaintenanceContractRecord } from "../../ports/driven/maintenance-contract.record";
import type { MaintenanceContractDocument } from "./maintenance-contract.schema";

@Injectable()
export class MongoMaintenanceContractRepository
  extends MongoCollectionRepository<MaintenanceContractRecord>
  implements AbstractMaintenanceContractRepository
{
  constructor(
    @InjectModel("MaintenanceContract", "cases") model: Model<MaintenanceContractDocument>,
  ) {
    super(model);
  }
}
