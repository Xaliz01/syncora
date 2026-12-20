import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractPageViewRepository } from "../../ports/driven/page-view.repository.port";
import type { PageViewRecord } from "../../ports/driven/page-view.record";
import type { PageViewDocument } from "./page-view.schema";

@Injectable()
export class MongoPageViewRepository
  extends MongoCollectionRepository<PageViewRecord>
  implements AbstractPageViewRepository
{
  constructor(@InjectModel("PageView", "organizations") model: Model<PageViewDocument>) {
    super(model);
  }
}
