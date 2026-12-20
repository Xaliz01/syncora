import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractCaseTemplateRepository } from "../../ports/driven/case-template.repository.port";
import type { CaseTemplateRecord } from "../../ports/driven/case-template.record";
import type { CaseTemplateDocument } from "./case-template.schema";

@Injectable()
export class MongoCaseTemplateRepository
  extends MongoCollectionRepository<CaseTemplateRecord>
  implements AbstractCaseTemplateRepository
{
  constructor(@InjectModel("CaseTemplate", "cases") model: Model<CaseTemplateDocument>) {
    super(model);
  }
}
