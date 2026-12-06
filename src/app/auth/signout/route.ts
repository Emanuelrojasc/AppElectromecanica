import { type NextRequest, NextResponse } from "next/server";
import { fail, httpStatus } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    const result = fail("FORBIDDEN");
    return NextResponse.json(result, { status: httpStatus("FORBIDDEN") });
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  return NextResponse.redirect(new URL("/login", request.url), 303);
}
