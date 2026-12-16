-- Plataforma da lista de fornecedores da O.N Conceito.
-- Mesmo modelo da ListaJota/listafnc, em banco proprio.
--
--   anon       -> nao le nada;
--   comprador  -> le fornecedores ativos e categorias; da propria linha em
--                 membros so escreve ultimo_acesso;
--   admin      -> le e escreve a lista inteira.
-- Estar logado nao basta: toda politica exige linha ativa em membros.

-- Membros (compradores liberados e admins) -------------------------------

create table public.membros (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  criado_em timestamptz not null default now(),
  admin boolean not null default false,
  ultimo_acesso timestamptz,
  ativo boolean not null default true,
  desativado_em timestamptz,
  motivo_desativacao text,
  -- Venda que causou o bloqueio automatico (reembolso/chargeback). Serve
  -- para uma compra NOVA reativar o acesso sem que o reenvio da antiga reative.
  bloqueado_pela_venda text
);

alter table public.membros enable row level security;

create policy "membro le a propria linha"
  on public.membros for select to authenticated
  using ((select auth.uid()) = id);

create policy "membro atualiza a propria linha"
  on public.membros for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Funcoes auxiliares das politicas ----------------------------------------

create function public.eh_membro()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.membros where id = auth.uid() and ativo) $$;

-- Admin bloqueado perde a escrita junto com a leitura.
create function public.eh_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.membros where id = auth.uid() and admin and ativo) $$;

create function public.tocar_atualizado_em()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.atualizado_em = now();
  return new;
end $$;

-- Fornecedores ------------------------------------------------------------

create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text,
  telefone text,
  instagram text,
  cidade text,
  estado text,
  observacoes text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index fornecedores_categoria_idx on public.fornecedores (categoria);

alter table public.fornecedores enable row level security;

create policy "membro le fornecedores ativos" on public.fornecedores
  for select to authenticated using (ativo and (select public.eh_membro()));
create policy "admin le tudo" on public.fornecedores
  for select to authenticated using ((select public.eh_admin()));
create policy "admin insere" on public.fornecedores
  for insert to authenticated with check ((select public.eh_admin()));
create policy "admin atualiza" on public.fornecedores
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "admin remove" on public.fornecedores
  for delete to authenticated using ((select public.eh_admin()));

create trigger fornecedores_atualizado_em
  before update on public.fornecedores
  for each row execute function public.tocar_atualizado_em();

-- Categorias (nome e ordem que o comprador ve) ----------------------------

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  chave text unique not null,
  nome text not null,
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

alter table public.categorias enable row level security;

create policy "membro le categorias" on public.categorias
  for select to authenticated using ((select public.eh_membro()));
create policy "admin insere categorias" on public.categorias
  for insert to authenticated with check ((select public.eh_admin()));
create policy "admin atualiza categorias" on public.categorias
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "admin remove categorias" on public.categorias
  for delete to authenticated using ((select public.eh_admin()));

-- Compras vindas do postback da PerfectPay --------------------------------
-- Ninguem le pelo site: so a service_role das Edge Functions.

create table public.compras (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  -- HMAC do CPF ou CNPJ com o segredo CPF_SEGREDO. Hash puro nao bastaria: sao so
  -- 11 digitos, da para testar todos.
  documento_hash text,
  codigo_venda text unique,
  status_enum integer,
  status_texto text,
  produto text,
  valor numeric,
  -- Postback sem o token e sem o documento do comprador.
  payload jsonb,
  recebido_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index compras_email_idx on public.compras (email);
alter table public.compras enable row level security;

-- Freio contra quem fica chutando e-mail/CPF na pagina de ativacao --------

create table public.tentativas_ativacao (
  id bigint generated always as identity primary key,
  ip text,
  email text,
  sucesso boolean not null default false,
  quando timestamptz not null default now()
);

create index tentativas_ip_idx on public.tentativas_ativacao (ip, quando desc);
alter table public.tentativas_ativacao enable row level security;

-- Permissoes ---------------------------------------------------------------
-- Tudo explicito: projetos novos do Supabase podem nao dar grant automatico
-- nas tabelas de public, e nos antigos o automatico e aberto demais.

revoke all on public.membros, public.fornecedores, public.categorias,
  public.compras, public.tentativas_ativacao from public, anon, authenticated;

grant select on public.membros to authenticated;
-- RLS controla linhas, nao colunas. Sem este corte por coluna o comprador
-- se promoveria a admin com um PATCH.
grant update (ultimo_acesso) on public.membros to authenticated;
grant select, insert, update, delete on public.fornecedores, public.categorias to authenticated;

grant select, insert, update, delete on public.membros, public.fornecedores,
  public.categorias, public.compras, public.tentativas_ativacao to service_role;

revoke execute on function public.eh_membro(), public.eh_admin() from public, anon;
grant execute on function public.eh_membro(), public.eh_admin() to authenticated, service_role;
