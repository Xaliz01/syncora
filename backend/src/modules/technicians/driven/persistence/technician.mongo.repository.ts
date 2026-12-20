import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractTechnicianRepository } from "../../ports/driven/technician.repository.port";
import type { TechnicianRecord } from "../../ports/driven/technician.record";
import type { TechnicianDocument } from "./technician.schema";

@Injectable()
export class MongoTechnicianRepository
  extends MongoCollectionRepository<TechnicianRecord>
  implements AbstractTechnicianRepository
{
  constructor(@InjectModel("Technician", "technicians") model: Model<TechnicianDocument>) {
    super(model);
  }
}
