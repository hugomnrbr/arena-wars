-- Arena Wars: matchmaking 1v1 sem filtrar por mapa.
-- O mapa é sorteado no momento em que o segundo jogador entra na fila.
-- As classes e os critérios de tipo/balanceamento continuam individuais/compartilhados como antes.

CREATE OR REPLACE FUNCTION public.join_arena_matchmaking(
  p_match_type text DEFAULT 'normal',
  p_balance_mode text DEFAULT 'standard',
  p_map_type text DEFAULT 'classic',
  p_class_id text DEFAULT 'assassin'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  qkey text;
  opponent public.arena_matchmaking_queue;
  new_session uuid;
  selected_map text;
  available_maps text[] := ARRAY[
    'classic',
    'canyon',
    'islands',
    'volcano',
    'glacier',
    'ruins',
    'citadel'
  ];
  normalized_match_type text := coalesce(nullif(p_match_type, ''), 'normal');
  normalized_balance_mode text := coalesce(nullif(p_balance_mode, ''), 'standard');
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'É necessário entrar na conta.';
  END IF;

  IF normalized_match_type NOT IN ('normal', 'ranked') THEN
    RAISE EXCEPTION 'Tipo de partida inválido.';
  END IF;

  -- O mapa deixa de fazer parte da chave: jogadores em mapas diferentes
  -- podem se encontrar na mesma fila.
  qkey := concat_ws('|', '1v1', normalized_match_type, normalized_balance_mode);
  PERFORM pg_advisory_xact_lock(hashtextextended(qkey, 0));

  -- Evita entradas duplicadas do próprio jogador.
  DELETE FROM public.arena_matchmaking_queue
  WHERE user_id = uid;

  -- Também encontra entradas antigas, cuja queue_key ainda continha o mapa.
  SELECT *
  INTO opponent
  FROM public.arena_matchmaking_queue
  WHERE match_type = normalized_match_type
    AND balance_mode = normalized_balance_mode
    AND user_id <> uid
  ORDER BY created_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    DELETE FROM public.arena_matchmaking_queue
    WHERE user_id = opponent.user_id;

    -- Sorteia um mapa suportado pelo game.js. O mesmo valor é salvo
    -- na sessão e enviado aos dois clientes pelo payload.
    selected_map := available_maps[
      floor(random() * array_length(available_maps, 1))::integer + 1
    ];

    INSERT INTO public.arena_match_sessions (
      host_id,
      guest_id,
      host_class_id,
      guest_class_id,
      match_type,
      balance_mode,
      map_type
    )
    VALUES (
      opponent.user_id,
      uid,
      opponent.class_id,
      coalesce(nullif(p_class_id, ''), 'assassin'),
      normalized_match_type,
      normalized_balance_mode,
      selected_map
    )
    RETURNING id INTO new_session;

    RETURN jsonb_build_object(
      'status', 'matched',
      'match', public.arena_match_payload(new_session)
    );
  END IF;

  INSERT INTO public.arena_matchmaking_queue (
    user_id,
    queue_key,
    match_type,
    balance_mode,
    map_type,
    class_id
  )
  VALUES (
    uid,
    qkey,
    normalized_match_type,
    normalized_balance_mode,
    coalesce(nullif(p_map_type, ''), 'classic'),
    coalesce(nullif(p_class_id, ''), 'assassin')
  )
  ON CONFLICT (user_id) DO UPDATE
  SET queue_key = EXCLUDED.queue_key,
      match_type = EXCLUDED.match_type,
      balance_mode = EXCLUDED.balance_mode,
      map_type = EXCLUDED.map_type,
      class_id = EXCLUDED.class_id,
      created_at = now();

  RETURN jsonb_build_object('status', 'waiting');
END;
$function$;

-- Mantém a função disponível para os clientes autenticados.
GRANT EXECUTE ON FUNCTION public.join_arena_matchmaking(text, text, text, text)
TO authenticated;
