-- Numeros publicos da pagina de venda que o dono atualiza pelo painel
-- (ex.: seguidores do Instagram). Qualquer visitante le; so admin escreve.
-- So entra aqui o que ja e publico no site: nada de contato ou segredo.

create table public.site_config (
  chave text primary key,
  valor text not null,
  atualizado_em timestamptz not null default now()
);

alter table public.site_config enable row level security;

create policy "todos leem" on public.site_config
  for select to anon, authenticated using (true);
create policy "admin insere config" on public.site_config
  for insert to authenticated with check ((select public.eh_admin()));
create policy "admin atualiza config" on public.site_config
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));

revoke all on public.site_config from public, anon, authenticated;
grant select on public.site_config to anon, authenticated;
grant insert, update on public.site_config to authenticated;
grant select, insert, update, delete on public.site_config to service_role;

insert into public.site_config (chave, valor) values ('seguidores', '15900');
