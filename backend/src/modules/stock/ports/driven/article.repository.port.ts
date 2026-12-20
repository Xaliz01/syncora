import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { ArticleRecord } from "./article.record";

export abstract class AbstractArticleRepository extends AbstractMongoRepository<ArticleRecord> {}
