import { NextResponse } from "next/server";
import { getDeploymentVersion } from "@/lib/deployment-version";

export const dynamic = "force-dynamic";

export function GET() {
  const version = getDeploymentVersion();
  return NextResponse.json(
    { version },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
