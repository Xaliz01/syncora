import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractPrestationRepository } from "../../ports/driven/prestation.repository.port";
import type { PrestationRecord } from "../../ports/driven/prestation.record";
import type { PrestationDocument } from "./prestation.schema";

@Injectable()
export class MongoPrestationRepository
  extends MongoCollectionRepository<PrestationRecord>
  implements AbstractPrestationRepository
{
  constructor(@InjectModel("Prestation", "stock") model: Model<PrestationDocument>) {
    super(model);
  }
}
