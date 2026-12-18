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

// Feedback dos clientes. Vazio: a secao some. So avaliacao de verdade.
// Estes vem da pagina de avaliacoes do site da loja (nota e total em AVALIACOES).
// Quando chegar feedback de quem comprou a lista, entra aqui do mesmo jeito.
export const AVALIACOES = {
  nota: "4,9",
  total: "94",
  link: "https://www.onconceito.com.br/avaliacoes/",
};
export const DEPOIMENTOS = [
  { nome: "Tiago A.", detalhe: "Conjunto Nike Thermo Dry", texto: "Peça muito estilosa, veste bem demais! Qualidade acima da média e chegou tudo certinho. Já virei cliente, recomendo sem medo!" },
  { nome: "Ana Gabrielly", detalhe: "Comprou de presente", texto: "Chegou tudo certinho e o atendimento é impecável. Com toda certeza comprarei outras peças!!" },
  { nome: "Lucas G.", detalhe: "Camisa, bermuda e boné LCS", texto: "Gostei muito, caimento muito bom, tamanho certinho e chamativo." },
  { nome: "Davi S.", detalhe: "Camisa Streetwear Nike", texto: "Ótima camisa, entrega rápida, boa qualidade e confiança!" },
  { nome: "Alef P.", detalhe: "Camisa Pima LCS", texto: "Produto de qualidade, atendimento atencioso, rápido. Obrigado de coração." },
  { nome: "Cristiano M.", detalhe: "Bermuda", texto: "Bermuda linda demais, e totalmente confiável comprar na ON CONCEITO." },
];

export function zap(texto) {
  return `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(texto)}`;
}
export const SUPORTE = zap("Olá! Preciso de ajuda com o meu acesso à lista de fornecedores.");
export const COMPRAR = LOJA.checkout || zap("Olá! Quero comprar a lista de fornecedores da O.N Conceito.");
