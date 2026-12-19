-- Upsell "Contato do assessor" (order bump no checkout da PerfectPay).
--
-- O contato fica numa tabela que ninguem le direto: so a funcao abaixo
-- entrega, e so para quem comprou o upsell (ou admin, ou liberado na mao).
-- O numero NAO vai neste arquivo: o repositorio e publico. Ele e gravado
-- direto no banco:
--   insert into public.extras (chave, nome, telefone)
--   values ('assessor', 'Nome', '11999999999')
--   on conflict (chave) do update set nome = excluded.nome,
--     telefone = excluded.telefone, atualizado_em = now();

create table public.extras (
  chave text primary key,
  nome text not null,
  telefone text not null,
  atualizado_em timestamptz not null default now()
);

alter table public.extras enable row level security;
revoke all on public.extras from public, anon, authenticated;
grant select, insert, update, delete on public.extras to service_role;

-- Liberacao manual, para quando a compra nao chegar pelo postback.
alter table public.membros add column assessor boolean not null default false;

-- Comprou se existe venda aprovada (status 2) no e-mail do membro com
-- "assessor" no produto. Confere tambem o payload inteiro: dependendo da
-- configuracao, a PerfectPay manda o order bump dentro do postback do
-- produto principal em vez de uma venda separada.
create function public.contato_assessor()
returns table (nome text, telefone text)
language sql stable security definer set search_path = ''
as $$
  select e.nome, e.telefone
  from public.extras e
  where e.chave = 'assessor'
    and exists (
      select 1 from public.membros m
      where m.id = auth.uid() and m.ativo
        and (
          m.admin or m.assessor
          or exists (
            select 1 from public.compras c
            where lower(c.email) = lower(m.email)
              and c.status_enum = 2
              and (c.produto ilike '%assessor%' or c.produto ilike '%acessor%'
                   or c.payload::text ilike '%assessor%' or c.payload::text ilike '%acessor%')
          )
        )
    )
$$;

revoke execute on function public.contato_assessor() from public, anon;
grant execute on function public.contato_assessor() to authenticated, service_role;
