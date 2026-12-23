import { revalidatePath, revalidateTag } from "next/cache";

/**
 * Invalidates all storefront Data Cache entries ("storefront" tag) and key public routes
 * immediately so admin edits appear on the next page load without waiting for stale TTLs.
 */
export function revalidateStorefront(extraPaths: string[] = []): void {
  try {
    revalidateTag("storefront", { expire: 0 });
  } catch {
    // Ignore outside Next.js request/cache runtime (e.g., node:test)
  }

  const paths = new Set([
    "/",
    "/shop",
    "/collections",
    "/about-us",
    "/faqs",
    "/pricing",
    "/contact-us",
    ...extraPaths,
  ]);

  try {
    revalidatePath("/", "layout");
    for (const path of paths) {
      revalidatePath(path);
    }
  } catch {
    // Ignore outside Next.js request/cache runtime
  }
}
