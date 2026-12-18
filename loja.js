// Tudo que muda sem mexer em layout: preco, checkout, contatos.
export const LOJA = {
  // Link do checkout da PerfectPay (https://go.perfectpay.com.br/...).
  // Vazio: os botoes de compra abrem o WhatsApp da loja.
  checkout: "https://checkout.perfectpay.com.br/pay/PPU38CQIHI8",

  // Aparece "10x de R$ 49,70" grande e "ou R$ 497 a vista" pequeno.
  // Conferir com o parcelamento real do checkout.
  vezes: "10",
  parcela: "49,70",
  preco: "497",

  whatsapp: "5527999685133",
  instagram: "https://www.instagram.com/onconceitoofc1/",
  site: "https://www.onconceito.com.br/",
};

// Feedback de quem comprou a lista. Vazio: a secao some.
// DEPOIMENTOS_EXEMPLO = true mostra o aviso "Depoimentos de exemplo": estes textos
// sao so para o cliente ver como fica. Antes de vender, troque por depoimentos
// reais (com autorizacao) e passe para false.
export const DEPOIMENTOS_EXEMPLO = true;
export const DEPOIMENTOS = [
  { nome: "Rafael M.", detalhe: "Loja masculina · Vitória, ES", texto: "Eu comprava camiseta de um revendedor e pagava quase o dobro. Achei o fornecedor de Goiânia na lista e já fiz o primeiro pedido direto." },
  { nome: "Juliana S.", detalhe: "Vende pelo Instagram · BH, MG", texto: "A lista se pagou na primeira compra. Hoje compro mais barato e minha margem subiu muito." },
  { nome: "Diego A.", detalhe: "Começou a revender · Campinas, SP", texto: "Tava começando do zero e não sabia onde comprar. Chamei uns três fornecedores no WhatsApp e todos responderam no mesmo dia." },
  { nome: "Thiago R.", detalhe: "Loja de bairro · Serra, ES", texto: "Achava que fornecedor bom só vendia pra loja grande. Comprei uma grade pequena de bermuda e já tô no terceiro pedido." },
  { nome: "Camila F.", detalhe: "Loja de roupas · Salvador, BA", texto: "Os contatos são separados por peça e cidade, então em dez minutos achei o que eu precisava. Valeu cada centavo." },
  { nome: "Lucas P.", detalhe: "Loja de calçados · Curitiba, PR", texto: "Troquei dois fornecedores que eu já tinha por uns da lista. Mesma qualidade e preço bem menor no tênis." },
];

export function zap(texto) {
  return `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(texto)}`;
}
export const SUPORTE = zap("Olá! Preciso de ajuda com o meu acesso à lista de fornecedores.");
export const COMPRAR = LOJA.checkout || zap("Olá! Quero comprar a lista de fornecedores da O.N Conceito.");
