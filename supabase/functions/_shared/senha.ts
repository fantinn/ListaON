/**
 * Regras da senha e geracao de senha automatica. Usado por `ativar` (o
 * comprador escolhe) e pelo painel (a senha sai pronta), para os dois lados
 * concordarem sobre o que e uma senha valida.
 */

// Limite do bcrypt: alem de 72 bytes ele ignora o resto em silencio.
const MAXIMO_BYTES = 72;
export const MINIMO = 8;

/** Devolve a mensagem do problema, ou null se a senha passa. */
export function conferirSenha(senha: string): string | null {
  if (senha.length < MINIMO) return `A senha precisa ter pelo menos ${MINIMO} caracteres.`;
  if (new TextEncoder().encode(senha).length > MAXIMO_BYTES) {
    return "A senha é longa demais. Use no máximo 72 caracteres.";
  }
  if (!/[a-zA-Z]/.test(senha)) return "A senha precisa ter pelo menos uma letra.";
  if (!/[0-9]/.test(senha)) return "A senha precisa ter pelo menos um número.";
  if (!/[^a-zA-Z0-9]/.test(senha)) {
    return "A senha precisa ter pelo menos um caractere especial, como ! @ # $ ou -.";
  }
  return null;
}

// Sem i, l, o, 0, 1: some a duvida de leitura quando alguem digita a senha.
const LETRAS = "abcdefghjkmnpqrstuvwxyz";
const DIGITOS = "23456789";

function sortear(alfabeto: string, quantidade: number) {
  // Descarta a sobra do byte para nao favorecer as primeiras letras.
  const teto = 256 - (256 % alfabeto.length);
  let saida = "";
  while (saida.length < quantidade) {
    for (const b of crypto.getRandomValues(new Uint8Array(quantidade * 2))) {
      if (b < teto && saida.length < quantidade) saida += alfabeto[b % alfabeto.length];
    }
  }
  return saida;
}

/** Ex.: on-kfwm-7392. Nada dela vem do e-mail nem fica guardado. */
export function gerarSenha() {
  return `on-${sortear(LETRAS, 5)}-${sortear(DIGITOS, 5)}`;
}
