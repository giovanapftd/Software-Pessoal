// Sincronização com o Supabase.
// Cada item do app vira uma linha na tabela "dados" (chave = id do item).
// Sem login ou sem internet, o app continua funcionando só neste aparelho.
const SUPABASE_URL = "https://gcaxgyvvlalmygveowns.supabase.co";
// Chave publishable: feita para ficar no front-end. Quem protege os dados é o RLS do banco.
const SUPABASE_CHAVE = "sb_publishable_wH8qWz423J8dxg3KI8Wf6Q_P4J78kG0";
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
    avisar("Sem sincronizar agora. Os dados continuam salvos neste aparelho.");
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
  $("#sync-form").hidden = Boolean(usuario);
  $("#sync-sair").hidden = !usuario;
}

function entrou(novo) {
  const dono = localStorage.getItem(CHAVE_DONO);
  if (novo && dono && dono !== novo.id) {
    // Evita mandar os dados de uma conta para outra
    avisar("Este aparelho já tem dados de outra conta.");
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
    if (error) return avisar("Não consegui entrar. Confira o e-mail, a senha e a internet.");
    $("#sync-form").reset();
  });
  $("#sync-sair").addEventListener("click", async () => {
    await banco.auth.signOut({ scope: "local" });
    avisar("Você saiu. Os dados continuam neste aparelho.");
  });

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
  $("#sync-form").hidden = true;
  $("#sync-sair").hidden = true;
  avisar("Sem internet: salvando só neste aparelho.");
}
