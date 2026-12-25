// Progresso do dia
function mostrarProgresso(itens, dia) {
  const doDia = itens.filter(i => (i.tipo === "Tarefa" || i.tipo === "Estudo") && i.data === dia);
  const feitos = doDia.filter(i => i.feito).length;
  const porcento = doDia.length ? Math.round(feitos / doDia.length * 100) : 0;
  document.querySelector("#anel").style.setProperty("--p", porcento + "%");
  document.querySelector("#anel strong").textContent = porcento + "%";
  document.querySelector("#feitas").textContent = `${feitos} de ${doDia.length} tarefas e estudos feitos`;
}

// Cronômetro de foco
let minutos = 25, restante = 25 * 60, relogio = null;
const botaoIniciar = document.querySelector("#iniciar");

function mostrarTempo() {
  const m = String(Math.floor(restante / 60)).padStart(2, "0");
  const s = String(restante % 60).padStart(2, "0");
  document.querySelector("#tempo").textContent = `${m}:${s}`;
}
function parar() {
  clearInterval(relogio);
  relogio = null;
  botaoIniciar.textContent = "Iniciar";
}
function zerar(novo = minutos) {
  parar();
  minutos = novo;
  restante = novo * 60;
  mostrarTempo();
}
botaoIniciar.addEventListener("click", () => {
  if (relogio) return parar();
  if (restante === 0) zerar();
  const fim = Date.now() + restante * 1000;
  botaoIniciar.textContent = "Pausar";
  relogio = setInterval(() => {
    restante = Math.max(0, Math.round((fim - Date.now()) / 1000));
    mostrarTempo();
    if (restante === 0) parar();
  }, 250);
});
document.querySelector("#zerar").addEventListener("click", () => zerar());
for (const botao of document.querySelectorAll("[data-min]")) {
  botao.addEventListener("click", () => zerar(Number(botao.dataset.min)));
}

// Hábitos: recomeçam a cada dia
const HABITOS = { "💧 Água": 8, "🏃 Movimento": 1 };
const chaveHabitos = () => "meu-dia-habitos-" + new Date().toLocaleDateString("en-CA");

function mostrarHabitos() {
  const contagem = JSON.parse(localStorage.getItem(chaveHabitos())) || {};
  const area = document.querySelector("#habitos");
  area.innerHTML = "";
  for (const [nome, meta] of Object.entries(HABITOS)) {
    const atual = contagem[nome] || 0;
    const botao = document.createElement("button");
    botao.className = "habito";
    botao.textContent = `${nome}: ${atual}/${meta}`;
    botao.addEventListener("click", () => {
      contagem[nome] = atual >= meta ? 0 : atual + 1;
      localStorage.setItem(chaveHabitos(), JSON.stringify(contagem));
      mostrarHabitos();
    });
    area.append(botao);
  }
}
mostrarHabitos();
