import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { InvoiceRecord } from "./invoice.record";

export abstract class AbstractInvoiceRepository extends AbstractMongoRepository<InvoiceRecord> {}
