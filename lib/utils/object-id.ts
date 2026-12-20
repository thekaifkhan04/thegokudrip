const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Checks whether a string is a valid 24-character hexadecimal MongoDB ObjectId.
 */
export function isValidObjectId(value: string | null | undefined): boolean {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value);
}
