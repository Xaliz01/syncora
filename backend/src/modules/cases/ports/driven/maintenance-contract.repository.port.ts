import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { MaintenanceContractRecord } from "./maintenance-contract.record";

export abstract class AbstractMaintenanceContractRepository extends AbstractMongoRepository<MaintenanceContractRecord> {}
