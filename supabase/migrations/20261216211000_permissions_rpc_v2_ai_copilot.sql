-- engineering_permissions_rpc_v2 accepte le module « ai_copilot » (action Voir seulement).
-- Changement compatible : la signature et le résultat sont inchangés, seul un module de plus est accepté.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.engineering_permissions_rpc_v2'::regproc);
  if position('ai_copilot' in def) = 0 then
    def := replace(def, '''stock_bons'',''stock_couts'')', '''stock_bons'',''stock_couts'',''ai_copilot'')');
    def := replace(def, 'OR (module_name IN (''accueil'',''stats'') AND action_name<>''view'')', 'OR (module_name IN (''accueil'',''stats'',''ai_copilot'') AND action_name<>''view'')');
    execute def;
  end if;
end $$;
