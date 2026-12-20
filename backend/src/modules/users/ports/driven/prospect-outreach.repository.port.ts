import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { ProspectOutreachRecord } from "./prospect-outreach.record";

export abstract class AbstractProspectOutreachRepository extends AbstractMongoRepository<ProspectOutreachRecord> {}
