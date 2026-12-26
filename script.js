const CHAVE = "meu-dia-itens";
const CATEGORIAS = {
  Inicio:     { nome: "Início",    icone: "🏠", dica: "" },
  Tarefa:     { nome: "Tarefas",   icone: "✅", dica: "O que você precisa fazer?" },
  Estudo:     { nome: "Estudos",   icone: "📚", dica: "O que vai estudar?" },
  Financa:    { nome: "Finanças",  icone: "💰", dica: "Ex.: salário, lanche" },
  Anotacao:   { nome: "Anotações", icone: "📝", dica: "Escreva sua anotação" }
};
const $ = seletor => document.querySelector(seletor);
let atual = "Inicio";
let itens = JSON.parse(localStorage.getItem(CHAVE)) || [];

const hoje = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-DD
const reais = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const temData = () => atual === "Tarefa" || atual === "Estudo";

function salvar() {
  localStorage.setItem(CHAVE, JSON.stringify(itens));
  mostrar();
}

function criar(tag, texto) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  return elemento;
}

// Cartões fecham dia 15 e vencem dia 22
const CARTOES = ["Santander", "Nubank"];

// Mês (contado desde o ano 0) em que fecha a fatura de uma data
function fatura(data) {
  const [ano, mes, dia] = data.split("-").map(Number);
  return ano * 12 + mes - 1 + (dia > 15 ? 1 : 0);
}
const diaDoMes = (n, dia) => `${dia}/${String(n % 12 + 1).padStart(2, "0")}`;

function mostrarCartoes(lancamentos) {
  const aberta = fatura(hoje());
  const diaHoje = Number(hoje().slice(8));
  $("#cartoes").innerHTML = "";
  for (const nome of CARTOES) {
    const total = n => lancamentos
      .filter(i => i.conta === nome && fatura(i.data) === n)
      .reduce((soma, i) => soma + Math.abs(i.valor), 0);
    const caixa = criar("div", "");
    caixa.className = "cartao";
    caixa.append(criar("h2", "Cartão " + nome),
      criar("p", `Fatura aberta: ${reais(total(aberta))}`),
      criar("small", `Fecha ${diaDoMes(aberta, 15)}, vence ${diaDoMes(aberta, 22)}`));
    // Entre os dias 16 e 22 a fatura anterior está fechada e ainda vai vencer
    if (diaHoje > 15 && diaHoje <= 22) {
      caixa.append(criar("p", `Fatura fechada: ${reais(total(aberta - 1))}, vence ${diaDoMes(aberta - 1, 22)}`));
    }
    $("#cartoes").append(caixa);
  }
}

function mostrarCatalogo() {
  $("#catalogo").innerHTML = "";
  for (const [chave, cat] of Object.entries(CATEGORIAS)) {
    const botao = criar("button", cat.nome);
    botao.setAttribute("aria-pressed", chave === atual);
    botao.prepend(criar("span", cat.icone));
    botao.addEventListener("click", () => {
      atual = chave;
      $("#formulario").reset();
      $("#busca").value = "";
      $("#data").value = hoje();
      mostrar();
    });
    $("#catalogo").append(botao);
  }
}

function mostrar() {
  mostrarCatalogo();
  const cat = CATEGORIAS[atual];
  $("#inicio").hidden = atual !== "Inicio";
  $("#painel").hidden = atual === "Inicio";
  if (atual === "Inicio") return mostrarProgresso(itens, hoje());
  $("#nome").textContent = cat.nome;
  $("#titulo").placeholder = cat.dica;
  $("#data").hidden = !temData() && atual !== "Financa";
  $("#conta").hidden = atual !== "Financa";
  $("#cartoes").hidden = atual !== "Financa";
  $("#valor").hidden = atual !== "Financa";
  $("#valor").required = atual === "Financa";
  $("#busca").hidden = atual !== "Anotacao";

  const daCategoria = itens.filter(i => i.tipo === atual);
  const busca = $("#busca").value.toLowerCase();
  const visiveis = daCategoria.filter(i => i.titulo.toLowerCase().includes(busca));
  if (temData()) visiveis.sort((a, b) => a.data.localeCompare(b.data));

  if (atual === "Financa") {
    // Compras no cartão entram na fatura, não no saldo
    const saldo = daCategoria.filter(i => !i.conta).reduce((soma, i) => soma + i.valor, 0);
    $("#resumo").textContent = "Saldo em conta: " + reais(saldo);
    mostrarCartoes(daCategoria);
  } else if (temData()) {
    const feitos = daCategoria.filter(i => i.feito).length;
    $("#resumo").textContent = `${feitos} de ${daCategoria.length} feitos`;
  } else {
    $("#resumo").textContent = `${daCategoria.length} anotações`;
  }

  $("#lista").innerHTML = "";
  if (!visiveis.length) $("#lista").append(criar("li", "Nada por aqui ainda."));

  for (const item of visiveis) {
    const li = document.createElement("li");
    if (item.feito) li.classList.add("feito");
    if (temData()) {
      const caixa = document.createElement("input");
      caixa.type = "checkbox";
      caixa.checked = item.feito;
      caixa.setAttribute("aria-label", "Feito: " + item.titulo);
      caixa.addEventListener("change", () => { item.feito = caixa.checked; salvar(); });
      li.append(caixa);
    }
    li.append(criar("span", item.titulo));
    if (temData()) {
      const dia = item.data.split("-").reverse().join("/");
      const atrasado = item.data < hoje() && !item.feito;
      li.append(criar("small", atrasado ? dia + " (atrasado)" : dia));
    }
    if (atual === "Financa") {
      const dia = item.data.split("-").reverse().join("/");
      li.append(criar("small", (item.conta ? item.conta + ", " : "") + dia), criar("strong", reais(item.valor)));
    }
    const apagar = criar("button", "Apagar");
    apagar.addEventListener("click", () => { itens = itens.filter(o => o !== item); salvar(); });
    li.append(apagar);
    $("#lista").append(li);
  }
}

$("#formulario").addEventListener("submit", evento => {
  evento.preventDefault();
  const titulo = $("#titulo").value.trim();
  if (!titulo) return;
  itens.push({ titulo, tipo: atual, data: $("#data").value || hoje(), valor: Number($("#valor").value), feito: false, conta: atual === "Financa" ? $("#conta").value : "" });
  $("#formulario").reset();
  $("#data").value = hoje();
  salvar();
});

$("#busca").addEventListener("input", mostrar);
$("#data").value = hoje();
$("#data-hoje").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
mostrar();
