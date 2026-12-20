import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { TeamRecord } from "./team.record";

export abstract class AbstractTeamRepository extends AbstractMongoRepository<TeamRecord> {}
