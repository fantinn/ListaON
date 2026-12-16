/**
 * Dados inventados, so para o servidor local. Nenhum fornecedor, telefone ou
 * comprador aqui existe. As contas tambem so funcionam na sua maquina.
 */
export const SEGREDOS = { PERFECTPAY_TOKEN: "token-de-teste", CPF_SEGREDO: "segredo-de-teste" };

export const CONTAS = [
  { email: "admin@teste.local", senha: "admin-teste-1", admin: true },
  { email: "comprador@teste.local", senha: "compra-teste-1" },
];

// Compra aprovada que ainda nao liberou o acesso: use em ativar.html.
export const COMPRA_SEM_ACESSO = { email: "novo@teste.local", cpf: "111.222.333-96" };

export const CATEGORIAS = [
  "Camisetas e oversized", "Polos", "Bermudas", "Calças e jeans",
  "Peças de frio", "Calçados", "Acessórios", "Contatos bônus",
];

const CIDADES = [["São Paulo", "SP"], ["Goiânia", "GO"], ["Vila Velha", "ES"], ["Brusque", "SC"], ["Nova Serrana", "MG"], ["Fortaleza", "CE"]];
const NOTAS = ["Atacado a partir de 10 peças", "Grade fechada do P ao GG", "Envia para todo o Brasil", "Pedido mínimo de 6 pares", null, "Catálogo novo toda semana"];

export const FORNECEDORES = CATEGORIAS.slice(0, -1).flatMap((categoria, c) =>
  Array.from({ length: 4 + (c % 3) }, (_, i) => {
    const [cidade, estado] = CIDADES[(c + i) % CIDADES.length];
    return {
      nome: `Fornecedor Exemplo ${String(c * 6 + i + 1).padStart(2, "0")}`,
      categoria, cidade, estado,
      telefone: `279000${String(c * 6 + i + 1).padStart(5, "0")}`,
      instagram: i % 2 ? null : `exemplo.${c}${i}`,
      observacoes: NOTAS[(c * 2 + i) % NOTAS.length],
    };
  }),
).concat([
  { nome: "Designer Exemplo", categoria: "Contatos bônus", telefone: "27900090001", instagram: "designer.exemplo", cidade: null, estado: null, observacoes: "Identidade visual, posts e etiquetas" },
  { nome: "Criador de Site Exemplo", categoria: "Contatos bônus", telefone: "27900090002", instagram: "site.exemplo", cidade: null, estado: null, observacoes: "Loja virtual e página de vendas" },
  { nome: "Gestor de Tráfego Exemplo", categoria: "Contatos bônus", telefone: "27900090003", instagram: "trafego.exemplo", cidade: null, estado: null, observacoes: "Anúncios no Instagram e Facebook" },
]);
