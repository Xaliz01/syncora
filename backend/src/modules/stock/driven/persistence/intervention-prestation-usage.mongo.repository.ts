import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractInterventionPrestationUsageRepository } from "../../ports/driven/intervention-prestation-usage.repository.port";
import type { InterventionPrestationUsageRecord } from "../../ports/driven/intervention-prestation-usage.record";
import type { InterventionPrestationUsageDocument } from "./intervention-prestation-usage.schema";

@Injectable()
export class MongoInterventionPrestationUsageRepository
  extends MongoCollectionRepository<InterventionPrestationUsageRecord>
  implements AbstractInterventionPrestationUsageRepository
{
  constructor(
    @InjectModel("InterventionPrestationUsage", "stock")
    model: Model<InterventionPrestationUsageDocument>,
  ) {
    super(model);
  }
}
