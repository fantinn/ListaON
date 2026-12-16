# O.N Conceito: lista de fornecedores

Página de venda, área do comprador e painel do administrador.
HTML, CSS e JavaScript puros no site; Supabase no banco, no login e nas funções; PerfectPay no checkout.

## Ver funcionando na sua máquina

Precisa do Node 24 ou mais novo. Não precisa de conta no Supabase.

```
cd dev
npm install
npm run dev
```

Abra http://localhost:4310. O banco fica na memória, com fornecedores inventados, e zera quando o servidor fecha. As contas de teste e uma compra pronta para ativar estão em `dev/dados-exemplo.mjs`.

`npm test`, na mesma pasta, testa a compra inteira, o reembolso e as permissões do banco.

As animações nascem ligadas, mesmo com os efeitos do Windows desligados. Nesse caso aparece um botão no topo para desligar. Para todos, o botão também fica no rodapé.

## Onde mudar cada coisa

| O quê | Onde |
|---|---|
| Preço, parcelas, link do checkout, WhatsApp | `loja.js` |
| Textos da página de venda | `index.html` |
| Fornecedores e categorias | painel, em `/admin.html` |
| Endereço do Supabase | `supabase-config.js` |

## Colocar no ar

### 1. Supabase

1. Crie um projeto novo, separado dos da ListaJota e da FNC.
2. Em Authentication, desligue o cadastro aberto ("Allow new users to sign up"). Quem cria conta são as funções.
3. Na raiz deste projeto:

```
npx supabase login
npx supabase link --project-ref SEU-PROJETO
npx supabase db push
npx supabase functions deploy
```

4. Cadastre os segredos no painel do Supabase, em Edge Functions > Secrets:

| Nome | Valor |
|---|---|
| `PERFECTPAY_TOKEN` | token do webhook, gerado na PerfectPay |
| `CPF_SEGREDO` | texto aleatório longo. Gere com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `PERFECTPAY_PRODUTO` | código do produto. Opcional, mas use se a conta vender outras coisas |

Guarde uma cópia do `CPF_SEGREDO`. Se ele mudar, quem comprou e ainda não ativou deixa de conseguir.

5. Em `supabase-config.js`, preencha `URL_PRODUCAO` e `CHAVE_PRODUCAO` (a chave *publishable*).

### 2. Administrador e fornecedores

Copie `admin/.env.example` para `admin/.env` e preencha. A `service_role` dá acesso total ao banco: ela só existe nesse arquivo, que o git ignora.

```
cd admin
npm install
node criar-admin.mjs voce@email.com
node importar-fornecedores.mjs lista.csv
```

Colunas do CSV: `nome, categoria, telefone, instagram, cidade, estado, observacoes`. Só `nome` é obrigatório. `--substituir` apaga a lista atual antes de importar.

### 3. PerfectPay

- Webhook de vendas: `https://SEU-PROJETO.supabase.co/functions/v1/perfectpay`
- Página de compra aprovada: `https://SEU-DOMINIO/ativar.html`
- Link do checkout: cole em `checkout`, no `loja.js`. Enquanto estiver vazio, os botões de compra abrem o WhatsApp da loja.

### 4. Site

Qualquer hospedagem de arquivos estáticos serve. O `vercel.json` já está pronto para a Vercel.

Antes de divulgar, faça uma compra de verdade: pague, ative, entre na lista, peça o reembolso e confira se o acesso caiu.

## Como a compra vira acesso

1. A PerfectPay avisa a função `perfectpay`, que grava a venda.
2. O comprador abre `/ativar.html`, informa o e-mail e o CPF ou CNPJ da compra e cria a senha.
3. Reembolso ou chargeback bloqueia o acesso. Comprar de novo libera.

O CPF não fica guardado, só um código gerado a partir dele.

## Pendente

O token do webhook é fixo, e a [documentação da PerfectPay](https://app.perfectpay.com.br/docs/api) recomenda conferir também a assinatura `X-Webhook-Signature`, sem publicar como ela é calculada. Peça o cálculo ao suporte deles. O lugar de conferir é `supabase/functions/perfectpay/index.ts`.

O arquivo `.github/workflows/supabase-keepalive.yml` checa o banco todo dia e abre uma issue se ele parar de responder.
