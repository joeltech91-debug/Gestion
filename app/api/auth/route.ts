import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
const schema = z.object({ email: z.string().email(), password: z.string().min(8) });
export async function POST(req: NextRequest) {
  const body = schema.safeParse(await req.json());
  if (!body.success) return NextResponse.json({ error: "Email ou mot de passe invalide (8 caractères minimum)." }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(body.data);
  if (error) return NextResponse.json({ error: "Identifiants incorrects." }, { status: 401 });
  return NextResponse.json({ user: { id: data.user.id, email: data.user.email } });
}
export async function DELETE() {
  const supabase = await createClient(); const { error } = await supabase.auth.signOut();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true });
}
