// Monta o texto do aviso a partir dos itens do app. Devolve null se não houver nada.
// deno-lint-ignore no-explicit-any
export function montarAviso(itens: any[], hoje: string) {
  const [ano, mes, dia] = hoje.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  const semana = data.getUTCDay();
  const amanha = new Date(data.getTime() + 86400000).toISOString().slice(0, 10);
  const linhas: string[] = [];
  const juntar = (rotulo: string, nomes: string[]) => {
    if (nomes.length) linhas.push(`${rotulo}: ${nomes.join(", ")}`);
  };
  const vivos = itens.filter((i) => !i.apagado);
  const agendados = vivos.filter((i) => ["Tarefa", "Estudo", "Faculdade"].includes(i.tipo));

  juntar("Estudar", agendados
    .filter((i) => i.dias && i.dias.includes(semana) && i.feitoEm !== hoje).map((i) => i.titulo));
  const pendentes = agendados.filter((i) => !i.dias && !i.feito);
  juntar("Hoje", pendentes.filter((i) => i.data === hoje)
    .map((i) => (i.modo ? `${i.modo} de ${i.titulo}` : i.titulo)));
  juntar("Amanhã", pendentes.filter((i) => i.tipo === "Faculdade" && i.data === amanha)
    .map((i) => `${i.modo} de ${i.titulo}`));
  juntar("Atrasado", pendentes.filter((i) => i.data && i.data < hoje).map((i) => i.titulo));
  juntar("Anotações", vivos.filter((i) => i.tipo === "Anotacao" && i.data === hoje).map((i) => i.titulo));

  // Cartões fecham dia 15 e vencem dia 22: avisa dia 20 e dia 22
  if (dia === 20 || dia === 22) {
    const fatura = (d: string) => {
      const [a, m, n] = d.split("-").map(Number);
      return a * 12 + m - 1 + (n > 15 ? 1 : 0);
    };
    const fechada = ano * 12 + mes - 1;
    for (const cartao of ["Santander", "Nubank"]) {
      const total = vivos.filter((i) =>
        i.tipo === "Financa" && i.conta === cartao && (i.forma ? i.forma === "credito" : true) &&
        !(i.pago ?? false) && fatura(i.data) === fechada
      ).reduce((soma, i) => soma + Math.abs(i.valor), 0);
      if (total > 0) {
        const valor = total.toFixed(2).replace(".", ",");
        linhas.push(`Cartão ${cartao}: R$ ${valor} ${dia === 22 ? "vence HOJE" : "vence dia 22"}`);
      }
    }
  }
  return linhas.length ? linhas.join("\n") : null;
}
