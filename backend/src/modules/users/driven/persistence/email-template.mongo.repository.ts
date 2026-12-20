import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractEmailTemplateRepository } from "../../ports/driven/email-template.repository.port";
import type { EmailTemplateRecord } from "../../ports/driven/email-template.record";
import type { EmailTemplateDocument } from "./email-template.schema";

@Injectable()
export class MongoEmailTemplateRepository
  extends MongoCollectionRepository<EmailTemplateRecord>
  implements AbstractEmailTemplateRepository
{
  constructor(@InjectModel("EmailTemplate", "users") model: Model<EmailTemplateDocument>) {
    super(model);
  }
}
