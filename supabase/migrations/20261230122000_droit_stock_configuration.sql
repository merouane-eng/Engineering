-- Droit « stock_configuration » (rubrique Configuration du Stock) paramétrable par personne. Ajout seulement.
DO $mig$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef('public.engineering_permissions_rpc_v2(text,text,text,text,jsonb,text,text,text)'::regprocedure) INTO d;
  IF position('stock_configuration' in d)=0 THEN
    n:=replace(d,$q$'pm_validation')$q$,$q$'pm_validation','stock_configuration')$q$);
    IF length(n)-length(d)<>44 THEN RAISE EXCEPTION 'engineering_permissions_rpc_v2 : texte inattendu'; END IF;
    EXECUTE n;
  END IF;
END $mig$;
