/**
 * HMAC do CPF ou CNPJ da compra. `perfectpay` grava e `ativar` confere: precisam usar a mesma
 * conta, por isso ela mora aqui.
 *
 * CPF tem so 11 digitos: um SHA-256 puro se quebra testando todos. Com a chave
 * CPF_SEGREDO, quem copiar a tabela nao consegue voltar ao numero.
 */
export async function hashDocumento(bruto: string): Promise<string | null> {
  const digitos = (bruto ?? "").replace(/[^0-9]/g, "");
  if (digitos.length !== 11 && digitos.length !== 14) return null;

  const segredo = Deno.env.get("CPF_SEGREDO");
  if (!segredo) throw new Error("CPF_SEGREDO nao configurado");

  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const resumo = await crypto.subtle.sign("HMAC", chave, enc.encode(digitos));
  return [...new Uint8Array(resumo)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
