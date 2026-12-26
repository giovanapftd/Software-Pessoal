import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { montarAviso } from "./regras.ts";

const banco = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function config() {
  const { data, error } = await banco.from("config_avisos").select("nome, valor");
  if (error) throw error;
  return Object.fromEntries(data.map((l) => [l.nome, l.valor]));
}

// Só o agendamento do banco pode chamar: ele manda o segredo no cabeçalho
Deno.serve(async (req) => {
  let c = await config();
  if (!c.segredo_cron || req.headers.get("x-cron-secret") !== c.segredo_cron) {
    return new Response("negado", { status: 401 });
  }
  if (!c.vapid_publica) {
    const k = webpush.generateVAPIDKeys();
    const { error } = await banco.from("config_avisos").insert([
      { nome: "vapid_publica", valor: k.publicKey },
      { nome: "vapid_privada", valor: k.privateKey },
    ]);
    if (error) throw error;
    c = await config();
  }
  webpush.setVapidDetails("https://giovanapftd.github.io/Software-Pessoal/", c.vapid_publica, c.vapid_privada);

  const { acao } = await req.json().catch(() => ({}));
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const { data: aparelhos, error } = await banco.from("inscricoes").select("*");
  if (error) throw error;

  let enviados = 0, falhas = 0;
  for (const usuario of new Set(aparelhos.map((a) => a.user_id))) {
    let texto: string | null = "As notificações estão funcionando.";
    if (acao !== "teste") {
      const itens = [];
      for (let inicio = 0; ; inicio += 1000) {
        const r = await banco.from("dados").select("valor").eq("user_id", usuario)
          .order("chave").range(inicio, inicio + 999);
        if (r.error) throw r.error;
        itens.push(...r.data.map((l) => l.valor));
        if (r.data.length < 1000) break;
      }
      texto = montarAviso(itens, hoje);
    }
    if (!texto) continue;
    for (const a of aparelhos.filter((a) => a.user_id === usuario)) {
      try {
        await webpush.sendNotification(
          { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          JSON.stringify({ titulo: "Lembretes de hoje", texto }),
          { TTL: 43200 },
        );
        enviados++;
      } catch (e) {
        falhas++;
        const status = (e as { statusCode?: number }).statusCode;
        // Aparelho que desinstalou ou bloqueou: remove da lista
        if (status === 404 || status === 410) await banco.from("inscricoes").delete().eq("endpoint", a.endpoint);
        else console.error(status, String(e));
      }
    }
  }
  return Response.json({ enviados, falhas });
});
