import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractInterventionRepository } from "../../ports/driven/intervention.repository.port";
import type { InterventionRecord } from "../../ports/driven/intervention.record";
import type { InterventionDocument } from "./intervention.schema";

@Injectable()
export class MongoInterventionRepository
  extends MongoCollectionRepository<InterventionRecord>
  implements AbstractInterventionRepository
{
  constructor(@InjectModel("Intervention", "cases") model: Model<InterventionDocument>) {
    super(model);
  }
}
