// Tudo que muda sem mexer em layout: preco, checkout, contatos.
export const LOJA = {
  // Link do checkout da PerfectPay (https://go.perfectpay.com.br/...).
  // Vazio: os botoes de compra abrem o WhatsApp da loja.
  checkout: "",

  preco: "497",
  parcelas: "12x de R$ 48,73",

  whatsapp: "5527999685133",
  instagram: "https://www.instagram.com/onconceitoofc1/",
  site: "https://www.onconceito.com.br/",
};

export function zap(texto) {
  return `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(texto)}`;
}
export const SUPORTE = zap("Olá! Preciso de ajuda com o meu acesso à lista de fornecedores.");
export const COMPRAR = LOJA.checkout || zap("Olá! Quero comprar a lista de fornecedores da O.N Conceito.");
