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

// Depoimentos da pagina de venda. Vazio: a secao some. So depoimento de
// cliente de verdade, com autorizacao. Exemplo:
//   { nome: "Lucas Andrade", detalhe: "Loja de roupas · Vitória - ES", texto: "Fechei com dois fornecedores na primeira semana." },
export const DEPOIMENTOS = [];

export function zap(texto) {
  return `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(texto)}`;
}
export const SUPORTE = zap("Olá! Preciso de ajuda com o meu acesso à lista de fornecedores.");
export const COMPRAR = LOJA.checkout || zap("Olá! Quero comprar a lista de fornecedores da O.N Conceito.");
