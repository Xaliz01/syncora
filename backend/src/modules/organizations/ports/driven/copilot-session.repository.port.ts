import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { CopilotSessionRecord } from "./copilot-session.record";

export abstract class AbstractCopilotSessionRepository extends AbstractMongoRepository<CopilotSessionRecord> {}
