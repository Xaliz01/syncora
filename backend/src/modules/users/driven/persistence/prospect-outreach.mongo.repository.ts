import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractProspectOutreachRepository } from "../../ports/driven/prospect-outreach.repository.port";
import type { ProspectOutreachRecord } from "../../ports/driven/prospect-outreach.record";
import type { ProspectOutreachDocument } from "./prospect-outreach.schema";

@Injectable()
export class MongoProspectOutreachRepository
  extends MongoCollectionRepository<ProspectOutreachRecord>
  implements AbstractProspectOutreachRepository
{
  constructor(@InjectModel("ProspectOutreach", "users") model: Model<ProspectOutreachDocument>) {
    super(model);
  }
}
