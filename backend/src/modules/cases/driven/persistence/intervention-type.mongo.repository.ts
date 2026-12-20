import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractInterventionTypeRepository } from "../../ports/driven/intervention-type.repository.port";
import type { InterventionTypeRecord } from "../../ports/driven/intervention-type.record";
import type { InterventionTypeDocument } from "./intervention-type.schema";

@Injectable()
export class MongoInterventionTypeRepository
  extends MongoCollectionRepository<InterventionTypeRecord>
  implements AbstractInterventionTypeRepository
{
  constructor(@InjectModel("InterventionType", "cases") model: Model<InterventionTypeDocument>) {
    super(model);
  }
}
