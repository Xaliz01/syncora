import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { InvoiceSequenceRecord } from "./invoice-sequence.record";

export abstract class AbstractInvoiceSequenceRepository extends AbstractMongoRepository<InvoiceSequenceRecord> {}
