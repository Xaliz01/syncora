import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { QuoteRecord } from "./quote.record";

export abstract class AbstractQuoteRepository extends AbstractMongoRepository<QuoteRecord> {}
