import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { IntegrationCredentialRecord } from "./integration-credential.record";

export abstract class AbstractIntegrationCredentialRepository extends AbstractMongoRepository<IntegrationCredentialRecord> {}
