// Progresso do dia
function mostrarProgresso(itens, dia) {
  const doDia = itens.filter(i => (i.tipo === "Tarefa" || i.tipo === "Estudo" || i.tipo === "Faculdade") && i.data === dia);
  const feitos = doDia.filter(i => i.feito).length;
  const porcento = doDia.length ? Math.round(feitos / doDia.length * 100) : 0;
  document.querySelector("#anel").style.setProperty("--p", porcento + "%");
  document.querySelector("#anel strong").textContent = porcento + "%";
  document.querySelector("#feitas").textContent = `${feitos} de ${doDia.length} itens de hoje feitos`;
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
document.querySelector("#minutos").addEventListener("change", e => {
  const novo = Math.min(180, Math.max(1, Math.round(Number(e.target.value)) || 25));
  e.target.value = novo;
  localStorage.setItem("meu-dia-minutos", novo);
  zerar(novo);
});
const salvo = Number(localStorage.getItem("meu-dia-minutos")) || 25;
document.querySelector("#minutos").value = salvo;
zerar(salvo);
