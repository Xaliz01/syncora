import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractCaseHistoryRepository } from "../../ports/driven/case-history.repository.port";
import type { CaseHistoryRecord } from "../../ports/driven/case-history.record";
import type { CaseHistoryDocument } from "./case-history.schema";

@Injectable()
export class MongoCaseHistoryRepository
  extends MongoCollectionRepository<CaseHistoryRecord>
  implements AbstractCaseHistoryRepository
{
  constructor(@InjectModel("CaseHistory", "cases") model: Model<CaseHistoryDocument>) {
    super(model);
  }
}
