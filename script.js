const CHAVE = "meu-dia-itens";
const CATEGORIAS = {
  Inicio:     { nome: "Início",    icone: '<path d="M3 11l9-8 9 8M5 10v11h14V10"/>', dica: "" },
  Tarefa:     { nome: "Tarefas",   icone: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>', dica: "O que você precisa fazer?" },
  Estudo:     { nome: "Estudos",   icone: '<path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14"/>', dica: "O que vai estudar?" },
  Financa:    { nome: "Finanças",  icone: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h3"/>', dica: "Ex.: salário, lanche" },
  Anotacao:   { nome: "Anotações", icone: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>', dica: "Escreva sua anotação" },
  Desejo:     { nome: "Desejos",   icone: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/>', dica: "O que você quer comprar?" }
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

// Lançamentos antigos: os da conta contam como pagos, os do cartão não
const estaPago = item => item.pago ?? !item.conta;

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
      .filter(i => i.conta === nome && fatura(i.data) === n && !estaPago(i))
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
    const icone = document.createElement("span");
    icone.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${cat.icone}</svg>`;
    botao.prepend(icone);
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
  $("#campo-pago").hidden = atual !== "Financa";
  $("#cartoes").hidden = atual !== "Financa";
  const desejo = atual === "Desejo";
  $("#valor").hidden = atual !== "Financa" && !desejo;
  $("#valor").required = atual === "Financa" || desejo;
  $("#valor").placeholder = desejo ? "Quanto custa" : "Valor (gasto com -)";
  $("#guardado").hidden = !desejo;
  $("#busca").hidden = atual !== "Anotacao";

  const daCategoria = itens.filter(i => i.tipo === atual);
  const busca = $("#busca").value.toLowerCase();
  const visiveis = daCategoria.filter(i => i.titulo.toLowerCase().includes(busca));
  if (temData()) visiveis.sort((a, b) => a.data.localeCompare(b.data));

  if (atual === "Financa") {
    // Compras no cartão entram na fatura, não no saldo
    const daConta = daCategoria.filter(i => !i.conta);
    const saldo = daConta.filter(estaPago).reduce((soma, i) => soma + i.valor, 0);
    const aPagar = daConta.filter(i => !estaPago(i) && i.valor < 0).reduce((soma, i) => soma - i.valor, 0);
    $("#resumo").textContent = `Saldo em conta: ${reais(saldo)} | Falta pagar: ${reais(aPagar)}`;
    mostrarCartoes(daCategoria);
  } else if (temData()) {
    const feitos = daCategoria.filter(i => i.feito).length;
    $("#resumo").textContent = `${feitos} de ${daCategoria.length} feitos`;
  } else if (desejo) {
    const falta = daCategoria.reduce((soma, i) => soma + Math.max(0, i.valor - i.guardado), 0);
    $("#resumo").textContent = "Falta no total: " + reais(falta);
  } else {
    $("#resumo").textContent = `${daCategoria.length} anotações`;
  }

  $("#lista").innerHTML = "";
  if (!visiveis.length) $("#lista").append(criar("li", "Nada por aqui ainda."));

  for (const item of visiveis) {
    const li = document.createElement("li");
    if (item.feito) li.classList.add("feito");
    if (atual === "Financa") {
      const rotulo = criar("label", " Pago");
      const marca = document.createElement("input");
      marca.type = "checkbox";
      marca.checked = estaPago(item);
      marca.addEventListener("change", () => { item.pago = marca.checked; salvar(); });
      rotulo.prepend(marca);
      li.append(rotulo);
    }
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
    if (desejo) {
      const falta = Math.max(0, item.valor - item.guardado);
      li.append(criar("small", `Custa ${reais(item.valor)} | Guardei ${reais(item.guardado)} | ${falta ? "Falta " + reais(falta) : "Já dá para comprar!"}`));
      const quanto = document.createElement("input");
      quanto.type = "number";
      quanto.step = "0.01";
      quanto.className = "quanto";
      quanto.placeholder = "R$";
      quanto.setAttribute("aria-label", "Valor a guardar em " + item.titulo);
      const guardar = criar("button", "Guardar");
      guardar.addEventListener("click", () => {
        item.guardado = Math.max(0, item.guardado + Number(quanto.value));
        salvar();
      });
      li.append(quanto, guardar);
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
  itens.push({ titulo, tipo: atual, data: $("#data").value || hoje(), valor: Number($("#valor").value), feito: false, pago: $("#pago").checked, guardado: Number($("#guardado").value), conta: atual === "Financa" ? $("#conta").value : "" });
  $("#formulario").reset();
  $("#data").value = hoje();
  salvar();
});

$("#busca").addEventListener("input", mostrar);
$("#data").value = hoje();
$("#data-hoje").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
mostrar();
