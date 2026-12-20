const MONGO_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

export function isMongoId(id: string): boolean {
  return MONGO_ID_PATTERN.test(id);
}
