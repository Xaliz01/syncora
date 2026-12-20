import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractArticleRepository } from "../../ports/driven/article.repository.port";
import type { ArticleRecord } from "../../ports/driven/article.record";
import type { ArticleDocument } from "./article.schema";

@Injectable()
export class MongoArticleRepository
  extends MongoCollectionRepository<ArticleRecord>
  implements AbstractArticleRepository
{
  constructor(@InjectModel("Article", "stock") model: Model<ArticleDocument>) {
    super(model);
  }
}
