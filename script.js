const CHAVE = "meu-dia-itens";
const CATEGORIAS = {
  Inicio:     { nome: "Início",    icone: '<path d="M3 11l9-8 9 8M5 10v11h14V10"/>', dica: "" },
  Tarefa:     { nome: "Tarefas",   icone: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>', dica: "O que você precisa fazer?" },
  Estudo:     { nome: "Estudos",   icone: '<path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14"/>', dica: "O que vai estudar?" },
  Faculdade:  { nome: "Faculdade", icone: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5"/>', dica: "Matéria e assunto" },
  Financa:    { nome: "Finanças",  icone: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h3"/>', dica: "Ex.: salário, lanche" },
  Anotacao:   { nome: "Anotações", icone: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>', dica: "Escreva sua anotação" },
  Desejo:     { nome: "Desejos",   icone: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/>', dica: "O que você quer comprar?" }
};
const $ = seletor => document.querySelector(seletor);
let atual = "Inicio";
let itens = JSON.parse(localStorage.getItem(CHAVE)) || [];

const hoje = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-DD
const reais = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const temData = () => ["Tarefa", "Estudo", "Faculdade"].includes(atual);

function salvar() {
  localStorage.setItem(CHAVE, JSON.stringify(itens));
  mostrar();
  window.aoSalvar?.(); // envia para a nuvem (sync.js)
}

function criar(tag, texto) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  return elemento;
}

// Lançamentos antigos: os da conta contam como pagos, os do cartão não
// Lançamentos antigos com cartão contam como crédito
const ehCredito = item => item.forma ? item.forma === "credito" : Boolean(item.conta);
const estaPago = item => item.pago ?? !item.conta;

// Cartões fecham dia 15 e vencem dia 22
const CARTOES = ["Santander", "Nubank"];

// Mês (contado desde o ano 0) em que fecha a fatura de uma data
function fatura(data) {
  const [ano, mes, dia] = data.split("-").map(Number);
  return ano * 12 + mes - 1 + (dia > 15 ? 1 : 0);
}
const diaDoMes = (n, dia) => `${dia}/${String(n % 12 + 1).padStart(2, "0")}`;

// Resumo do mês: só conta o que é meu, não o que outra pessoa vai pagar
const ehMeu = i => ["", "eu", "giovana"].includes((i.pessoa || "").toLowerCase());

// O resumo zera todo dia 10: cada período vai do dia 10 ao dia 9 do mês seguinte
function periodo(data) {
  const [ano, mes, dia] = data.split("-").map(Number);
  return ano * 12 + mes - 1 - (dia < 10 ? 1 : 0);
}

function mostrarResumo(lancamentos) {
  const doMes = lancamentos.filter(i => periodo(i.data) === periodo(hoje()));
  const soma = lista => lista.reduce((total, i) => total + Math.abs(i.valor), 0);
  const entradas = doMes.filter(i => i.valor > 0 && !ehCredito(i));
  const total = soma(entradas);
  const usado = soma(doMes.filter(i => !entradas.includes(i) && ehMeu(i)));
  const porcento = total ? Math.min(100, usado / total * 100) : (usado ? 100 : 0);

  const grafico = criar("span", Math.round(porcento) + "%");
  grafico.className = "rosca grande";
  grafico.style.setProperty("--p", porcento + "%");
  grafico.setAttribute("role", "img");
  grafico.setAttribute("aria-label", Math.round(porcento) + "% usado");
  const texto = criar("span", "");
  texto.append(
    criar("strong", `Recebi: ${reais(total)}`),
    criar("span", `Usei: ${reais(usado)}`),
    criar("span", `Ainda tenho: ${reais(total - usado)}`));
  texto.className = "valores";
  // O Vale Transporte (R$ 440) vem dentro do Pagamento: mostra separado
  const recebido = nome => soma(entradas.filter(i => i.titulo === nome));
  const pagamento = recebido("Pagamento");
  const vale = Math.min(440, pagamento);
  // "×" apaga o último valor lançado daquele tipo no mês
  function botaoApagar(nome) {
    const ultimo = entradas.filter(i => i.titulo === nome).at(-1);
    if (!ultimo) return "";
    const botao = criar("button", "×");
    botao.type = "button";
    botao.className = "tirar";
    botao.setAttribute("aria-label", "Apagar " + nome);
    botao.addEventListener("click", () => {
      if (!confirm(`Apagar ${nome} de ${reais(ultimo.valor)}?`)) return;
      itens = itens.filter(i => i !== ultimo);
      salvar();
    });
    return botao;
  }
  const letrinhas = criar("small", "");
  letrinhas.append(`Pagamento: ${reais(pagamento - vale)}`, botaoApagar("Pagamento"),
    ` · Vale Transporte: ${reais(vale)} · Adiantamento: ${reais(recebido("Adiantamento"))}`, botaoApagar("Adiantamento"));
  texto.append(letrinhas);
  $("#resumo").replaceChildren(grafico, texto);
}

// Divide uma compra em n meses, sem perder centavos
function parcelar(compra, n) {
  const centavos = Math.round(Math.abs(compra.valor) * 100);
  const base = Math.floor(centavos / n);
  const [ano, mes, dia] = compra.data.split("-").map(Number);
  const grupo = Date.now();
  return Array.from({ length: n }, (_, i) => ({
    ...compra,
    grupo,
    titulo: `${compra.titulo} (${i + 1}/${n})`,
    valor: -(base + (i === 0 ? centavos - base * n : 0)) / 100,
    // dia 28 no máximo, para existir em todos os meses
    data: new Date(ano, mes - 1 + i, Math.min(dia, 28)).toLocaleDateString("en-CA")
  }));
}

function mostrarCartoes(lancamentos) {
  const aberta = fatura(hoje());
  $("#cartoes").innerHTML = "";
  for (const nome of CARTOES) {
    // Compras pagas continuam no total; só saem quando a fatura inteira é quitada
    const doCartao = lancamentos.filter(i => ehCredito(i) && i.conta === nome && !i.quitado);
    const caixa = criar("div", "");
    caixa.className = "cartao " + nome.toLowerCase();
    const cabecalho = criar("h2", "");
    cabecalho.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/></svg>';
    cabecalho.append(nome);
    caixa.append(cabecalho);

    // Faturas já fechadas que ainda não foram quitadas, e depois a aberta
    const anteriores = [...new Set(doCartao.map(i => fatura(i.data)).filter(n => n < aberta))].sort((a, b) => a - b);
    for (const n of [...anteriores, aberta]) {
      const compras = doCartao.filter(i => fatura(i.data) === n);
      const total = compras.reduce((soma, i) => soma + Math.abs(i.valor), 0);
      caixa.append(criar("p", `Fatura ${n === aberta ? "aberta" : "fechada"}: ${reais(total)}`),
        criar("small", `Fecha ${diaDoMes(n, 15)}, vence ${diaDoMes(n, 22)}`));

      if (!compras.length) continue;
      const rotulo = criar("label", " Paguei a fatura");
      rotulo.className = "quitar";
      const marca = document.createElement("input");
      marca.type = "checkbox";
      marca.addEventListener("change", () => {
        if (!confirm(`Pagou a fatura de ${diaDoMes(n, 22)} do ${nome} (${reais(total)})? As compras dela saem da lista.`)) {
          marca.checked = false;
          return;
        }
        // Somem da tela, mas continuam no "Usei" do mês: o dinheiro foi gasto
        for (const compra of compras) Object.assign(compra, { quitado: true, pago: true });
        salvar();
      });
      rotulo.prepend(marca);
      caixa.append(rotulo);
    }
    $("#cartoes").append(caixa);
  }
}

// Tudo o que é de hoje, mais tarefas e estudos atrasados
function mostrarDia() {
  const agora = new Date();
  const mes = agora.toLocaleDateString("pt-BR", { month: "long" });
  $("#titulo-dia").textContent = `${agora.getDate()} de ${mes[0].toUpperCase() + mes.slice(1)}`;
  const lista = $("#dia");
  lista.innerHTML = "";
  const doDia = itens.filter(i => {
    const agendado = ["Tarefa", "Estudo", "Faculdade"].includes(i.tipo);
    if (i.tipo === "Desejo" || i.tipo === "Financa") return false;
    return i.data === hoje() || (agendado && i.data && i.data < hoje() && !i.feito);
  });
  if (!doDia.length) lista.append(criar("li", "Nada marcado para hoje."));
  for (const item of doDia) {
    const li = document.createElement("li");
    const financa = item.tipo === "Financa";
    if (item.tipo !== "Anotacao" && !(financa && !ehCredito(item) && estaPago(item))) {
      const marca = document.createElement("input");
      marca.type = "checkbox";
      marca.checked = financa ? estaPago(item) : item.feito;
      marca.setAttribute("aria-label", (financa ? "Pago: " : "Feito: ") + item.titulo);
      marca.addEventListener("change", () => {
        if (financa) item.pago = marca.checked;
        else marcar(item, marca.checked);
        salvar();
      });
      li.append(marca);
      if (marca.checked && !financa) li.classList.add("feito");
    }
    let detalhe = CATEGORIAS[item.tipo].nome;
    if (financa) detalhe += ": " + reais(item.valor) + (item.conta ? " no " + item.conta : "") + (item.pessoa ? " (" + item.pessoa + ")" : "");
    if (item.modo) detalhe += ": " + item.modo.toLowerCase();
    if (item.data < hoje()) detalhe += " (atrasado)";
    li.append(criar("span", item.titulo), criar("small", detalhe));
    lista.append(li);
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
      $("#data").value = hoje();
      mostrar();
    });
    $("#catalogo").append(botao);
  }
}

// Estudos semanais: calcula se caem hoje e se já foram feitos hoje
const NOMES_DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
function atualizarSemanais() {
  for (const item of itens.filter(i => i.dias)) {
    // "9999-12-31" significa que não é dia desse estudo
    item.data = item.dias.includes(new Date().getDay()) ? hoje() : "9999-12-31";
    item.feito = item.feitoEm === hoje();
  }
}
function marcar(item, valor) {
  item.feito = valor;
  item.feitoEm = valor ? hoje() : "";
}

// Ignora maiúsculas, acentos, espaços e o "s" do plural
const chaveCategoria = nome => nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().trim().replace(/s$/, "");

function mostrar() {
  atualizarSemanais();
  mostrarCatalogo();
  const cat = CATEGORIAS[atual];
  $("#inicio").hidden = atual !== "Inicio";
  $("#painel").hidden = atual === "Inicio";
  if (atual === "Inicio") {
    mostrarDia();
    return mostrarProgresso(itens, hoje());
  }
  $("#nome").textContent = cat.nome;
  $("#titulo").placeholder = cat.dica;
  $("#dias").hidden = atual !== "Estudo";
  $("#modo").hidden = atual !== "Faculdade";
  $("#data").hidden = atual !== "Faculdade" && atual !== "Tarefa" && atual !== "Anotacao";
  $("#campo-sem-data").hidden = $("#data").hidden;
  $("#data").disabled = $("#sem-data").checked;
  $("#conta").hidden = atual !== "Financa";
  const entrada = atual === "Financa" && $("#lanc").value !== "Compra";
  $("#lanc").hidden = atual !== "Financa";
  $("#parcelas").hidden = atual !== "Financa" || entrada || $("#forma").value !== "credito";
  for (const campo of ["#conta", "#forma", "#pessoa"]) $(campo).hidden = atual !== "Financa" || entrada;
  $("#titulo").hidden = entrada;
  $("#titulo").required = !entrada;
  $("#cartoes").hidden = atual !== "Financa";
  const desejo = atual === "Desejo";
  $("#valor").hidden = atual !== "Financa" && !desejo;
  $("#valor").required = atual === "Financa" || desejo;
  $("#valor").placeholder = desejo ? "Quanto custa" : (entrada ? "Quanto recebi" : "Valor da compra");
  $("#guardado").hidden = !desejo;
  $("#categoria").hidden = atual !== "Anotacao";

  const daCategoria = itens.filter(i => i.tipo === atual);
  // O que entrou (pagamento, adiantamento) aparece só no resumo lá em cima
  const visiveis = daCategoria.filter(i => !i.quitado && !(atual === "Financa" && i.valor > 0 && !ehCredito(i)));
  if (temData()) visiveis.sort((a, b) => (a.data || "9999").localeCompare(b.data || "9999"));

  if (atual === "Financa") {
    mostrarResumo(daCategoria);
    mostrarCartoes(daCategoria);
  } else if (temData()) {
    const feitos = daCategoria.filter(i => i.feito).length;
    $("#resumo").textContent = `${feitos} de ${daCategoria.length} feitos`;
  } else if (desejo) {
    $("#resumo").textContent = "";
  } else {
    $("#resumo").textContent = `${daCategoria.length} anotações`;
  }

  $("#lista").innerHTML = "";
  $("#lista").classList.toggle("por-pessoa", atual === "Financa");
  const caixasPessoas = {};
  // Uma caixinha por pessoa; o total soma o crédito das faturas aberta e fechadas
  function caixaDa(item) {
    const quem = ehMeu(item) ? "Giovana" : item.pessoa.trim();
    const chave = quem.toLowerCase();
    if (!caixasPessoas[chave]) {
      const caixa = criar("li", "");
      caixa.className = "pessoa";
      const total = criar("strong", "");
      const compras = document.createElement("ul");
      caixa.append(criar("h2", quem), total, compras);
      $("#lista").append(caixa);
      caixasPessoas[chave] = { total, compras, soma: 0 };
    }
    const dona = caixasPessoas[chave];
    if (ehCredito(item) && fatura(item.data) <= fatura(hoje())) dona.soma += Math.abs(item.valor);
    dona.total.textContent = "Na fatura: " + reais(dona.soma);
    return dona.compras;
  }
  const quadros = {};
  $("#categorias").innerHTML = "";
  function quadro(nome = "Sem categoria") {
    const chave = chaveCategoria(nome);
    if (!quadros[chave]) {
      const caixa = criar("li", "");
      caixa.className = "quadro";
      quadros[chave] = document.createElement("ul");
      caixa.append(criar("h2", nome), quadros[chave]);
      $("#lista").append(caixa);
      $("#categorias").append(new Option(nome));
    }
    return quadros[chave];
  }
  if (!visiveis.length) $("#lista").append(criar("li", "Nada por aqui ainda."));

  for (const item of visiveis) {
    const li = document.createElement("li");
    if (item.feito) li.classList.add("feito");
    if (atual === "Financa" && (ehCredito(item) || !estaPago(item))) {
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
      caixa.addEventListener("change", () => { marcar(item, caixa.checked); salvar(); });
      li.append(caixa);
    }
    li.append(criar("span", item.titulo));
    if (temData()) {
      const dia = item.dias
        ? item.dias.map(d => NOMES_DIAS[d]).join(", ")
        : item.data ? item.data.split("-").reverse().join("/") : "Sem data";
      const atrasado = item.data && item.data < hoje() && !item.feito;
      if (item.modo) {
        const dias = Math.round((new Date(item.data) - new Date(hoje())) / 86400000);
        const prazo = dias === 0 ? "é hoje" : dias === 1 ? "falta 1 dia" : dias > 1 ? `faltam ${dias} dias` : "data passou";
        const situacao = item.data ? "Pendente, " + prazo : "Pendente";
        const pronto = item.modo === "Prova" ? "Feita" : "Entregue";
        li.append(criar("small", `${item.modo}, ${dia}, ${item.feito ? pronto : situacao}`));
      } else {
        li.append(criar("small", atrasado ? dia + " (atrasado)" : dia));
      }
    }
    if (atual === "Financa") {
      const dia = item.data.split("-").reverse().join("/");
      li.classList.add("compra");
      const detalhe = criar("small", "");
      if (item.conta) {
        const banco = criar("b", item.conta);
        banco.className = item.conta.toLowerCase();
        detalhe.append(banco, ehCredito(item) ? `crédito, vence ${diaDoMes(fatura(item.data), 22)}` : `débito, ${dia}`);
      } else {
        detalhe.textContent = dia;
      }
      li.append(detalhe, criar("strong", reais(item.valor)));
    }
    if (desejo) {
      const falta = Math.max(0, item.valor - item.guardado);
      li.append(criar("small", `Custa ${reais(item.valor)} | Guardei ${reais(item.guardado)} | ${falta ? "Falta " + reais(falta) : "Já dá para comprar!"}`));
      const porcento = item.valor > 0 ? Math.min(100, Math.max(0, item.guardado / item.valor * 100)) : 0;
      const grafico = criar("div", Math.floor(porcento) + "%");
      grafico.className = "rosca";
      grafico.style.setProperty("--p", porcento + "%");
      grafico.setAttribute("role", "img");
      grafico.setAttribute("aria-label", Math.floor(porcento) + "% guardado");
      li.prepend(grafico);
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
    apagar.addEventListener("click", () => {
      if (item.grupo && !confirm("Apagar todas as parcelas desta compra?")) return;
      itens = itens.filter(o => item.grupo ? o.grupo !== item.grupo : o !== item);
      salvar();
    });
    li.append(apagar);
    const destino = atual === "Anotacao" ? quadro(item.categoria) : atual === "Financa" ? caixaDa(item) : $("#lista");
    destino.append(li);
  }
}

$("#formulario").addEventListener("submit", evento => {
  evento.preventDefault();
  const lanc = atual === "Financa" ? $("#lanc").value : "";
  const entrada = lanc === "Pagamento" || lanc === "Adiantamento";
  const titulo = entrada ? lanc : $("#titulo").value.trim();
  if (!titulo) return;
  const dias = [...document.querySelectorAll("#dias input:checked")].map(c => Number(c.value));
  if (atual === "Estudo" && !dias.length) return alert("Escolha pelo menos um dia da semana.");
  const novo = ({ ...(atual === "Estudo" && { dias }), titulo, tipo: atual, data: $("#data").disabled && !$("#data").hidden ? "" : $("#data").value || hoje(), valor: lanc ? (entrada ? 1 : -1) * Math.abs(Number($("#valor").value)) : Number($("#valor").value), feito: false, pago: entrada || $("#forma").value === "debito",
    modo: atual === "Faculdade" ? $("#modo").value : "",
    forma: entrada ? "debito" : atual === "Financa" ? $("#forma").value : "",
    pessoa: lanc === "Compra" ? $("#pessoa").value.trim() : "", categoria: $("#categoria").value.trim() || undefined, guardado: Number($("#guardado").value), conta: lanc === "Compra" ? $("#conta").value : "" });
  const n = lanc === "Compra" && $("#forma").value === "credito" ? Number($("#parcelas").value) : 1;
  if (n === 1) itens.push(novo);
  else parcelar(novo, n).forEach(parcela => itens.push(parcela));
  $("#formulario").reset();
  $("#data").value = hoje();
  salvar();
});

$("#forma").addEventListener("change", mostrar);
$("#lanc").addEventListener("change", mostrar);
$("#sem-data").addEventListener("change", mostrar);
$("#data").value = hoje();
$("#data-hoje").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
mostrar();
