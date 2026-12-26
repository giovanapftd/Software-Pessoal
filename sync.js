// Sincronização com o Supabase.
// Cada item do app vira uma linha na tabela "dados" (chave = id do item).
// Sem login ou sem internet, o app continua funcionando só neste aparelho.
const SUPABASE_URL = "https://gcaxgyvvlalmygveowns.supabase.co";
// Chave publishable: feita para ficar no front-end. Quem protege os dados é o RLS do banco.
const SUPABASE_CHAVE = "sb_publishable_wH8qWz423J8dxg3KI8Wf6Q_P4J78kG0";
// Chave pública das notificações (a privada fica só no servidor)
const CHAVE_AVISOS = "BClowAZzsvAwj5vGV-5iIu8nEHshGZoeNChAW1wfHTCNzbSffUc6Rs_Ffm3mwmvnThWSo_ZLXA3qpLcr0k7b6Tg";
const CHAVE_BASE = "meu-dia-sync";   // como cada item estava na última sincronização
const CHAVE_DONO = "meu-dia-usuario"; // conta dona dos dados deste aparelho

const banco = window.supabase?.createClient(SUPABASE_URL, SUPABASE_CHAVE);
let usuario = null, sincronizando = false, repetir = false, espera = null;

const novoId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

// Transforma o item em texto para comparar. O banco muda a ordem dos campos, por isso ordenamos.
// Nos estudos semanais, "data" e "feito" são calculados a cada dia, então ficam de fora.
function assinatura(item) {
  const campos = Object.keys(item)
    .filter(c => item[c] !== undefined && !(item.dias && (c === "data" || c === "feito")))
    .sort();
  return JSON.stringify(campos.map(c => [c, item[c]]));
}

// Junta o que está no aparelho com o que está na nuvem.
// Mudou aqui desde a última vez: vale o daqui. Não mudou: vale o da nuvem.
function juntar(locais, base, remotos) {
  const aqui = new Map(locais.map(i => [i.id, i]));
  const nuvem = new Map(remotos.map(l => [l.chave, l.valor]));
  const resultado = [], enviar = [], novaBase = {};

  for (const id of new Set([...aqui.keys(), ...nuvem.keys(), ...Object.keys(base)])) {
    const local = aqui.get(id), remoto = nuvem.get(id);
    const mudouAqui = local ? assinatura(local) !== base[id] : id in base;
    let final = local;
    if (mudouAqui) {
      const valor = local ?? { apagado: true };
      if (!remoto || assinatura(valor) !== assinatura(remoto)) enviar.push({ chave: id, valor: { ...valor } });
    } else if (remoto) {
      final = remoto.apagado ? undefined : (local && assinatura(local) === assinatura(remoto) ? local : remoto);
    }
    if (final) {
      resultado.push(final);
      novaBase[id] = assinatura(final);
    }
  }
  return { resultado, enviar, novaBase };
}

async function baixar() {
  const linhas = [];
  // O Supabase devolve no máximo 1000 linhas por vez
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await banco.from("dados").select("chave, valor")
      .order("chave").range(inicio, inicio + 999);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

async function sincronizar() {
  if (!usuario) return;
  if (sincronizando) { repetir = true; return; }
  sincronizando = true;
  const dono = usuario.id;
  try {
    avisar("Sincronizando...");
    const remotos = await baixar();
    if (usuario?.id !== dono) return;

    // Daqui até o envio não há espera, para não perder nada digitado enquanto baixava
    let semId = false;
    for (const item of itens) if (!item.id) { item.id = novoId(); semId = true; }
    const base = JSON.parse(localStorage.getItem(CHAVE_BASE)) || {};
    const { resultado, enviar, novaBase } = juntar(itens, base, remotos);
    const mudou = resultado.length !== itens.length || resultado.some(i => !itens.includes(i));
    if (mudou || semId) {
      itens = resultado;
      localStorage.setItem(CHAVE, JSON.stringify(itens));
    }
    if (mudou) mostrar();

    if (enviar.length) {
      const agora = new Date().toISOString();
      const { error } = await banco.from("dados").upsert(
        enviar.map(l => ({ ...l, user_id: dono, atualizado_em: agora })),
        { onConflict: "user_id,chave" });
      if (error) throw error;
    }
    // Só grava a base depois que o envio deu certo
    localStorage.setItem(CHAVE_BASE, JSON.stringify(novaBase));
    avisar("Sincronizado às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
  } catch (erro) {
    console.error(erro);
    avisar("Não sincronizou. Salvo no aparelho.");
  } finally {
    sincronizando = false;
    if (repetir) { repetir = false; agendar(); }
  }
}

function agendar() {
  clearTimeout(espera);
  espera = setTimeout(sincronizar, 800);
}

function avisar(texto) {
  $("#sync-status").textContent = texto;
}

function mostrarLogin() {
  $("#sync-caixa").hidden = Boolean(usuario); // depois de entrar, o ícone some
  prepararSino();
}

const temAvisos = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// Guarda no banco o "endereço" deste aparelho, para o servidor saber onde avisar
async function inscrever() {
  const registro = await navigator.serviceWorker.ready;
  const atualInscricao = await registro.pushManager.getSubscription()
    ?? await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: CHAVE_AVISOS });
  const { endpoint, keys } = atualInscricao.toJSON();
  const { error } = await banco.from("inscricoes").upsert(
    { endpoint, p256dh: keys.p256dh, auth: keys.auth, user_id: usuario.id }, { onConflict: "endpoint" });
  if (error) throw error;
  return registro;
}

// O sino aparece só enquanto as notificações deste aparelho não estão ativas
async function prepararSino() {
  const sino = $("#sino");
  sino.hidden = true;
  if (!usuario || !temAvisos()) return;
  if (Notification.permission !== "granted") { sino.hidden = false; return; }
  try { await inscrever(); } catch (erro) { console.error(erro); sino.hidden = false; }
}

async function ativarAvisos() {
  try {
    if (await Notification.requestPermission() !== "granted") return avisar("Notificações bloqueadas.");
    const registro = await inscrever();
    $("#sino").hidden = true;
    await registro.showNotification("Notificações ativadas", { body: "Seu resumo chega às 8h.", icon: "icone-192.png" });
  } catch (erro) {
    console.error(erro);
    avisar("Não consegui ativar.");
  }
}

function entrou(novo) {
  const dono = localStorage.getItem(CHAVE_DONO);
  if (novo && dono && dono !== novo.id) {
    // Evita mandar os dados de uma conta para outra
    avisar("Outra conta neste aparelho.");
    banco.auth.signOut();
    return;
  }
  usuario = novo;
  mostrarLogin();
  if (usuario) {
    localStorage.setItem(CHAVE_DONO, usuario.id);
    agendar();
  }
}

if (banco) {
  // setTimeout: o Supabase pede para não chamar outras funções dele dentro deste aviso
  banco.auth.onAuthStateChange((_, sessao) => setTimeout(() => entrou(sessao?.user ?? null)));

  $("#sync-form").addEventListener("submit", async evento => {
    evento.preventDefault();
    avisar("Entrando...");
    const { error } = await banco.auth.signInWithPassword({
      email: $("#sync-email").value.trim(), password: $("#sync-senha").value });
    if (error) return avisar("Não entrou. Confira os dados.");
    $("#sync-form").reset();
  });
  $("#sino").addEventListener("click", ativarAvisos);
  window.aoSalvar = agendar;
  window.addEventListener("online", agendar);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) agendar(); });
  setInterval(() => { if (!document.hidden) sincronizar(); }, 30000);
  // Outra aba do app salvou: recarrega para não trabalhar com uma lista velha
  window.addEventListener("storage", e => {
    if (e.key !== CHAVE) return;
    itens = JSON.parse(e.newValue) || [];
    mostrar();
  });
  mostrarLogin();
} else {
  $("#sync-caixa").hidden = true;
  avisar("Sem internet. Salvo no aparelho.");
}
