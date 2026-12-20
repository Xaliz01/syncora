import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractQuoteRepository } from "../../ports/driven/quote.repository.port";
import type { QuoteRecord } from "../../ports/driven/quote.record";
import type { QuoteDocument } from "./quote.schema";

@Injectable()
export class MongoQuoteRepository
  extends MongoCollectionRepository<QuoteRecord>
  implements AbstractQuoteRepository
{
  constructor(@InjectModel("Quote", "cases") model: Model<QuoteDocument>) {
    super(model);
  }
}
