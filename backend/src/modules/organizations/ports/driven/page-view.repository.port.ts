import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { PageViewRecord } from "./page-view.record";

export abstract class AbstractPageViewRepository extends AbstractMongoRepository<PageViewRecord> {}
