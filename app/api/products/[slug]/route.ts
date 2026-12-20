import { NextResponse } from "next/server";
import { getProductBySlug } from "@/lib/services/storefront";
import { apiError } from "@/lib/utils/api-response";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const data = await getProductBySlug(slug);
  if (!data) {
    return apiError("Product not found.", 404);
  }
  return NextResponse.json({ ok: true, ...data });
}
