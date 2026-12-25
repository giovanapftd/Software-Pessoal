const CHAVE = "meu-dia-itens";
const formulario = document.querySelector("#formulario");
const titulo = document.querySelector("#titulo");
const tipo = document.querySelector("#tipo");
const data = document.querySelector("#data");
const lista = document.querySelector("#lista");
const vazio = document.querySelector("#vazio");

// Data local no formato AAAA-MM-DD
function hoje() {
  return new Date().toLocaleDateString("en-CA");
}

// Lê os itens salvos no navegador
let itens = JSON.parse(localStorage.getItem(CHAVE)) || [];

function salvar() {
  localStorage.setItem(CHAVE, JSON.stringify(itens));
}

// Redesenha a lista na tela
function mostrar() {
  lista.innerHTML = "";

  // Itens de hoje e os atrasados que ainda não foram feitos
  const visiveis = itens
    .filter(item => item.data === hoje() || (item.data < hoje() && !item.feito))
    .sort((a, b) => a.data.localeCompare(b.data));

  vazio.hidden = visiveis.length > 0;

  for (const item of visiveis) {
    const li = document.createElement("li");
    const atrasado = item.data < hoje();
    if (item.feito) li.classList.add("feito");
    if (atrasado) li.classList.add("atrasado");

    const caixa = document.createElement("input");
    caixa.type = "checkbox";
    caixa.checked = item.feito;
    caixa.setAttribute("aria-label", "Feito: " + item.titulo);
    caixa.addEventListener("change", () => {
      item.feito = caixa.checked;
      salvar();
      mostrar();
    });

    const texto = document.createElement("span");
    texto.textContent = item.titulo;

    const detalhe = document.createElement("small");
    detalhe.textContent = atrasado ? item.tipo + " (atrasado)" : item.tipo;

    const apagar = document.createElement("button");
    apagar.textContent = "Apagar";
    apagar.addEventListener("click", () => {
      itens = itens.filter(outro => outro !== item);
      salvar();
      mostrar();
    });

    li.append(caixa, texto, detalhe, apagar);
    lista.append(li);
  }
}

formulario.addEventListener("submit", evento => {
  evento.preventDefault(); // não recarrega a página
  if (!titulo.value.trim()) return;
  const futuro = data.value > hoje();
  itens.push({ titulo: titulo.value.trim(), tipo: tipo.value, data: data.value, feito: false });
  salvar();
  mostrar();
  titulo.value = "";
  if (futuro) alert("Salvo! Esse item vai aparecer no dia escolhido.");
});

data.value = hoje();
document.querySelector("#data-hoje").textContent =
  new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
mostrar();
