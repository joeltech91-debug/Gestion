import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const inputSchema = z.object({
 name: z.string().trim().min(2).max(120),
 channel: z.enum(["facebook","instagram","tiktok","whatsapp","google","email","other"]).default("social" as never),
 objective: z.enum(["traffic","leads","sales","awareness"]).default("traffic"),
 destination_url: z.string().url().max(2000),
 utm_source: z.string().max(120).optional().nullable(),
 utm_medium: z.string().max(120).optional().nullable(),
 utm_campaign: z.string().max(120).optional().nullable(),
 budget: z.coerce.number().min(0).max(1000000000).default(0),
 spend: z.coerce.number().min(0).max(1000000000).default(0),
 impressions: z.coerce.number().int().min(0).max(100000000000).default(0),
 clicks: z.coerce.number().int().min(0).max(100000000000).default(0),
 conversions: z.coerce.number().int().min(0).max(100000000000).default(0),
 revenue: z.coerce.number().min(0).max(1000000000).default(0),
 status: z.enum(["draft","active","paused","completed"]).default("draft"),
 start_date: z.string().date().optional().nullable(),
 end_date: z.string().date().optional().nullable()
});
async function context(){
 const supabase=await createClient();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user) throw new Error("UNAUTHENTICATED");
 const {data:profile,error}=await supabase.from("profiles").select("tenant_id").eq("id",user.id).single();
 if(error||!profile?.tenant_id) throw new Error("TENANT_REQUIRED");
 return {supabase,tenantId:profile.tenant_id};
}
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
function handle(e:unknown){const m=e instanceof Error?e.message:"";if(m==="UNAUTHENTICATED")return fail("Connexion requise.",401);if(m==="TENANT_REQUIRED")return fail("Entreprise introuvable pour ce compte.",403);return fail("Erreur lors du traitement des campagnes.",500);}
export async function GET(){try{const {supabase}=await context();const {data,error}=await supabase.from("marketing_campaigns").select("*").order("created_at",{ascending:false}).limit(500);if(error)throw error;return NextResponse.json({data:data||[]});}catch(e){return handle(e);}}
export async function POST(req:NextRequest){try{const {supabase,tenantId}=await context();const parsed=inputSchema.safeParse(await req.json());if(!parsed.success)return fail("Vérifiez les informations de la campagne.");const {data,error}=await supabase.from("marketing_campaigns").insert({...parsed.data,tenant_id:tenantId}).select("*").single();if(error)throw error;return NextResponse.json({data},{status:201});}catch(e){return handle(e);}}
export async function PATCH(req:NextRequest){try{const {supabase}=await context();const body=await req.json();const id=z.string().uuid().safeParse(body.id);const parsed=inputSchema.partial().safeParse(body.values);if(!id.success||!parsed.success||!Object.keys(parsed.data).length)return fail("Données de modification invalides.");const {data,error}=await supabase.from("marketing_campaigns").update(parsed.data).eq("id",id.data).select("*").single();if(error)throw error;return NextResponse.json({data});}catch(e){return handle(e);}}
export async function DELETE(req:NextRequest){try{const {supabase}=await context();const id=z.string().uuid().safeParse(new URL(req.url).searchParams.get("id"));if(!id.success)return fail("Identifiant invalide.");const {error}=await supabase.from("marketing_campaigns").delete().eq("id",id.data);if(error)throw error;return NextResponse.json({success:true});}catch(e){return handle(e);}}
