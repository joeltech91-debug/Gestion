import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest, ctx: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await ctx.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(campaignId)) {
    return NextResponse.json({ error: "Lien invalide." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("track_marketing_click", {
    p_campaign_id: campaignId,
    p_referrer: req.headers.get("referer"),
    p_user_agent: req.headers.get("user-agent")
  });
  if (error || typeof data !== "string") {
    return NextResponse.json({ error: "Cette campagne n'est pas disponible." }, { status: 404 });
  }
  let destination: URL;
  try { destination = new URL(data); } catch {
    return NextResponse.json({ error: "Destination de campagne invalide." }, { status: 500 });
  }
  if (!["http:", "https:"].includes(destination.protocol)) {
    return NextResponse.json({ error: "Protocole de destination interdit." }, { status: 400 });
  }
  return NextResponse.redirect(destination, 302);
}
