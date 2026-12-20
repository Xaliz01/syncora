import { Types, type Model, type PipelineStage } from "mongoose";

export type MongoQuery = Record<string, unknown>;

export type MongoFindOptions = {
  sort?: Record<string, 1 | -1>;
  skip?: number;
  limit?: number;
};

export type MongoUpdateOptions = {
  upsert?: boolean;
};

export abstract class AbstractMongoRepository<TRecord extends { id: string }> {
  abstract create(data: Record<string, unknown>): Promise<TRecord>;
  abstract find(query: MongoQuery, options?: MongoFindOptions): Promise<TRecord[]>;
  abstract count(query: MongoQuery): Promise<number>;
  abstract exists(query: MongoQuery): Promise<boolean>;
  abstract findOne(query: MongoQuery): Promise<TRecord | null>;
  abstract findById(id: string): Promise<TRecord | null>;
  abstract findOneAndUpdate(
    query: MongoQuery,
    update: Record<string, unknown>,
    options?: MongoUpdateOptions,
  ): Promise<TRecord | null>;
  abstract updateOne(
    query: MongoQuery,
    update: Record<string, unknown>,
    options?: MongoUpdateOptions,
  ): Promise<{ matchedCount: number }>;
  abstract updateMany(
    query: MongoQuery,
    update: Record<string, unknown>,
  ): Promise<{ modifiedCount: number }>;
  abstract deleteOne(query: MongoQuery): Promise<number>;
  abstract deleteMany(query: MongoQuery): Promise<number>;
  abstract insertMany(data: Record<string, unknown>[]): Promise<TRecord[]>;
  abstract save(record: TRecord): Promise<TRecord>;
  abstract aggregate<T>(pipeline: Record<string, unknown>[]): Promise<T[]>;
  abstract isValidId(id: string): boolean;
  abstract newId(): string;
  abstract findRawById(id: string): Promise<Record<string, unknown> | null>;
  abstract unsetFields(id: string, fields: Record<string, string>): Promise<void>;
}

function serializeValue(value: unknown): unknown {
  if (value == null) return value;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value !== null && "_bsontype" in value) {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(serializeValue);
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(source)) {
      if (key === "_id") {
        out.id = nested != null ? String(nested) : "";
        continue;
      }
      if (key === "__v") continue;
      out[key] = serializeValue(nested);
    }
    return out;
  }
  return value;
}

export function toPlainRecord<TRecord extends { id: string }>(doc: {
  toObject: (options?: Record<string, unknown>) => Record<string, unknown>;
}): TRecord {
  const raw = doc.toObject({ depopulate: true, versionKey: false });
  const serialized = serializeValue(raw) as Record<string, unknown>;
  const id = serialized.id != null ? String(serialized.id) : "";
  delete serialized.id;
  return { ...serialized, id } as TRecord;
}

function persistValue(value: unknown): unknown {
  if (value == null) return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(persistValue);
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(source)) {
      out[key] = persistValue(nested);
    }
    return out;
  }
  return value;
}

export class MongoCollectionRepository<
  TRecord extends { id: string },
> extends AbstractMongoRepository<TRecord> {
  // Generic wrapper: each collection injects its own schema document type.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly model: Model<any>) {
    super();
  }

  async create(data: Record<string, unknown>): Promise<TRecord> {
    const doc = await this.model.create(data);
    return toPlainRecord<TRecord>(doc);
  }

  async find(query: MongoQuery, options?: MongoFindOptions): Promise<TRecord[]> {
    let cursor = this.model.find(query);
    if (options?.sort) cursor = cursor.sort(options.sort);
    if (options?.skip != null) cursor = cursor.skip(options.skip);
    if (options?.limit != null) cursor = cursor.limit(options.limit);
    const docs = await cursor.exec();
    return docs.map((doc) => toPlainRecord<TRecord>(doc));
  }

  async count(query: MongoQuery): Promise<number> {
    return this.model.countDocuments(query).exec();
  }

  async exists(query: MongoQuery): Promise<boolean> {
    const found = await this.model.exists(query).exec();
    return Boolean(found);
  }

  async findOne(query: MongoQuery): Promise<TRecord | null> {
    const doc = await this.model.findOne(query).exec();
    return doc ? toPlainRecord<TRecord>(doc) : null;
  }

  async findById(id: string): Promise<TRecord | null> {
    const doc = await this.model.findById(id).exec();
    return doc ? toPlainRecord<TRecord>(doc) : null;
  }

  async findOneAndUpdate(
    query: MongoQuery,
    update: Record<string, unknown>,
    options?: MongoUpdateOptions,
  ): Promise<TRecord | null> {
    const doc = await this.model
      .findOneAndUpdate(query, update, { new: true, upsert: options?.upsert ?? false })
      .exec();
    return doc ? toPlainRecord<TRecord>(doc) : null;
  }

  async updateOne(
    query: MongoQuery,
    update: Record<string, unknown>,
    options?: MongoUpdateOptions,
  ): Promise<{ matchedCount: number }> {
    const result = await this.model
      .updateOne(query, update, { upsert: options?.upsert ?? false })
      .exec();
    return { matchedCount: result.matchedCount ?? 0 };
  }

  async updateMany(
    query: MongoQuery,
    update: Record<string, unknown>,
  ): Promise<{ modifiedCount: number }> {
    const result = await this.model.updateMany(query, update).exec();
    return { modifiedCount: result.modifiedCount ?? 0 };
  }

  async deleteOne(query: MongoQuery): Promise<number> {
    const result = await this.model.deleteOne(query).exec();
    return result.deletedCount ?? 0;
  }

  async deleteMany(query: MongoQuery): Promise<number> {
    const result = await this.model.deleteMany(query).exec();
    return result.deletedCount ?? 0;
  }

  async insertMany(data: Record<string, unknown>[]): Promise<TRecord[]> {
    const docs = await this.model.insertMany(data);
    return docs.map((doc) => toPlainRecord<TRecord>(doc));
  }

  async save(record: TRecord): Promise<TRecord> {
    const fields = { ...record } as TRecord & {
      createdAt?: unknown;
      updatedAt?: unknown;
    };
    const { id, ...rest } = fields;
    delete rest.createdAt;
    delete rest.updatedAt;
    const $set: Record<string, unknown> = {};
    const $unset: Record<string, ""> = {};
    for (const [key, value] of Object.entries(rest)) {
      if (value === undefined) $unset[key] = "";
      else $set[key] = persistValue(value);
    }
    const update: Record<string, unknown> = {};
    if (Object.keys($set).length > 0) update.$set = $set;
    if (Object.keys($unset).length > 0) update.$unset = $unset;
    const doc = await this.model.findOneAndUpdate({ _id: id }, update, { new: true }).exec();
    if (!doc) {
      throw new Error("Document introuvable");
    }
    return toPlainRecord<TRecord>(doc);
  }

  async aggregate<T>(pipeline: Record<string, unknown>[]): Promise<T[]> {
    return this.model.aggregate(pipeline as unknown as PipelineStage[]).exec() as Promise<T[]>;
  }

  isValidId(id: string): boolean {
    return Types.ObjectId.isValid(id);
  }

  newId(): string {
    return new Types.ObjectId().toString();
  }

  async findRawById(id: string): Promise<Record<string, unknown> | null> {
    const raw = await this.model.collection.findOne({ _id: new Types.ObjectId(id) });
    return (raw as Record<string, unknown> | null) ?? null;
  }

  async unsetFields(id: string, fields: Record<string, string>): Promise<void> {
    await this.model.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: fields });
  }
}
