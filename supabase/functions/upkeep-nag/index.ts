// Home Upkeep: daily nag email. Called once a day by pg_cron (x-cron-secret header, checked with sb_check_cron_secret).
// Emails Matt ONLY when at least one active task has next_due <= today (America/New_York), and keeps
// emailing every day until each task is marked done in the app.
// Needs the edge function secret RESEND_API_KEY. Optional: NAG_TO (defaults to the owner's sign-in email), NAG_FROM.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER = "2f388ba8-e793-41fd-a664-a582aeb33655";
const APP_URL = "https://mattkrnr.github.io/home-maintenance/";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const KIND_ICON: Record<string, string> = { replace: "🔧", clean: "🧽", call: "📞", check: "🔍", other: "🏠" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const todayNY = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

async function cronSecretOk(secret: string | null) {
  if (!secret) return false;
  const { data, error } = await db.rpc("sb_check_cron_secret", { p_secret: secret });
  return !error && data === true;
}

Deno.serve(async (req) => {
  if (!(await cronSecretOk(req.headers.get("x-cron-secret")))) return new Response("forbidden", { status: 403 });
  const dry = new URL(req.url).searchParams.has("dry");
  const today = todayNY();

  const { data: due, error } = await db.from("upkeep_tasks").select("*")
    .eq("user_id", OWNER).eq("active", true).lte("next_due", today).order("next_due");
  if (error) return new Response(error.message, { status: 500 });
  if (!due?.length) return Response.json({ sent: false, reason: "nothing due" });

  const { data: soon } = await db.from("upkeep_tasks").select("title,next_due")
    .eq("user_id", OWNER).eq("active", true).gt("next_due", today)
    .lte("next_due", new Date(Date.parse(today) + 7 * 864e5).toISOString().slice(0, 10)).order("next_due");

  const rows = due.map((t) => {
    const late = daysBetween(t.next_due, today);
    const when = late === 0 ? "due today" : `${late} day${late === 1 ? "" : "s"} overdue`;
    const extra = [t.area, t.contact && `Contact: ${t.contact}`].filter(Boolean).map(esc).join(" · ");
    const link = t.link ? ` · <a href="${esc(t.link)}">link</a>` : "";
    return `<li style="margin:0 0 10px"><b>${KIND_ICON[t.kind] ?? "🏠"} ${esc(t.title)}</b> — <span style="color:${late ? "#a33" : "#9a6a12"}">${when}</span>` +
      (extra || link ? `<br><span style="color:#777;font-size:14px">${extra}${link}</span>` : "") + `</li>`;
  }).join("");
  const soonHtml = soon?.length
    ? `<p style="color:#777;font-size:14px">Coming up this week: ${soon.map((s) => esc(s.title)).join(", ")}</p>` : "";
  const html = `<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:16px;line-height:1.45;color:#1f1d1a">
    <p>${due.length === 1 ? "One house task is" : `${due.length} house tasks are`} waiting on you:</p>
    <ul style="padding-left:18px">${rows}</ul>${soonHtml}
    <p><a href="${APP_URL}" style="background:#3d6b5a;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Mark done in Home Upkeep</a></p>
    <p style="color:#999;font-size:12px">You'll get this every morning until they're marked done.</p></div>`;
  const subject = `🏠 ${due.length} house task${due.length === 1 ? "" : "s"} due: ${due.slice(0, 2).map((t) => t.title).join(", ")}${due.length > 2 ? "…" : ""}`;

  if (dry) return new Response(html, { headers: { "content-type": "text/html" } });

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return Response.json({ sent: false, reason: "RESEND_API_KEY not set" }, { status: 503 });
  let to = Deno.env.get("NAG_TO");
  if (!to) to = (await db.auth.admin.getUserById(OWNER)).data.user?.email ?? undefined;
  if (!to) return Response.json({ sent: false, reason: "no recipient" }, { status: 500 });

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("NAG_FROM") ?? "Home Upkeep <onboarding@resend.dev>", to: [to], subject, html }),
  });
  if (!r.ok) return Response.json({ sent: false, reason: `resend ${r.status}: ${await r.text()}` }, { status: 502 });
  await db.from("upkeep_tasks").update({ last_emailed_on: today }).in("id", due.map((t) => t.id));
  return Response.json({ sent: true, count: due.length });
});
