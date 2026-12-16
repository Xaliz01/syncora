import * as fs from "fs";
import * as path from "path";

/**
 * Scratch directory inside this package (or CONTEXT_KIT_TEST_TMP).
 * OS temp is outside the directories a sandbox allows, and creating a
 * `.cursor` folder there fails with EPERM.
 */
export function makeTestDir(prefix: string): string {
  const fromEnv = process.env.CONTEXT_KIT_TEST_TMP;
  const bases = [fromEnv, path.resolve(__dirname, "..", "..", "tmp")].filter(
    (value): value is string => !!value,
  );
  let lastError: unknown;
  for (const base of bases) {
    try {
      fs.mkdirSync(base, { recursive: true });
      return fs.mkdtempSync(path.join(base, prefix));
    } catch (err) {
      lastError = err;
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "EPERM" && code !== "EACCES" && code !== "EROFS") throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("No writable test directory");
}
