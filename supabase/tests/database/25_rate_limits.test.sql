-- Paso 68 · migración "rate_limits": hit_rate_limit cuenta por clave y ventana (now() es fijo dentro de la
-- transacción, así que todas las llamadas caen en la misma ventana). Solo service_role la ejecuta; authenticated no
-- puede llamarla ni leer rate_limits.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

\set admin_a '\'00000000-0000-4000-8000-00000000a001\''

-- 1–4 · como service_role: límite 2 → true, true, false; otra clave empieza de cero
set local role service_role;
select is(public.hit_rate_limit('t', 2, 60), true, 'primera llamada con límite 2 → true');
select is(public.hit_rate_limit('t', 2, 60), true, 'segunda llamada con límite 2 → true');
select is(public.hit_rate_limit('t', 2, 60), false, 'tercera llamada con límite 2 → false (bloqueado)');
select is(public.hit_rate_limit('otra', 2, 60), true, 'otra clave en la misma ventana → true');
reset role;

-- 5 · la ventana guardó los 3 intentos de la clave 't' (como postgres)
select is(
  (select hits from public.rate_limits where key = 't'),
  3,
  'rate_limits guarda los 3 intentos de la clave t en una sola ventana'
);

-- 6–7 · como authenticated: ni la función ni la tabla
select tests.authenticate_as(:admin_a);
select throws_ok(
  $$select public.hit_rate_limit('t', 2, 60)$$,
  '42501', null,
  'authenticated no puede ejecutar hit_rate_limit → 42501'
);
select throws_ok(
  $$select * from public.rate_limits$$,
  '42501', null,
  'authenticated no puede leer rate_limits → 42501'
);
select tests.clear_auth();

select * from finish();
rollback;
