-- Droit « operating_calculatrice » (calculatrice d'heures d'Operating Time) paramétrable par personne. Ajout seulement.
DO $mig$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef('public.engineering_permissions_rpc_v2(text,text,text,text,jsonb,text,text,text)'::regprocedure) INTO d;
  IF position('operating_calculatrice' in d)=0 THEN
    n:=replace(d,$q$'pm_validation','stock_configuration')$q$,$q$'pm_validation','stock_configuration','operating_calculatrice')$q$);
    IF length(n)-length(d)<>50 THEN RAISE EXCEPTION 'engineering_permissions_rpc_v2 : texte inattendu'; END IF;
    EXECUTE n;
  END IF;
END $mig$;
