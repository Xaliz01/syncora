import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { OrganizationRecord } from "./organization.record";

export abstract class AbstractOrganizationRepository extends AbstractMongoRepository<OrganizationRecord> {}
