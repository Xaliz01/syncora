import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractAgenceRepository } from "../../ports/driven/agence.repository.port";
import type { AgenceRecord } from "../../ports/driven/agence.record";
import type { AgenceDocument } from "./agence.schema";

@Injectable()
export class MongoAgenceRepository
  extends MongoCollectionRepository<AgenceRecord>
  implements AbstractAgenceRepository
{
  constructor(@InjectModel("Agence", "technicians") model: Model<AgenceDocument>) {
    super(model);
  }
}
