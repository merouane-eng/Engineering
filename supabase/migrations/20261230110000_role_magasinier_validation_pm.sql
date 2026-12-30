-- Rôle « magasinier » accepté sur l'effectif (déjà proposé par l'application) et droit
-- « pm_validation » paramétrable par personne. Élargissement seulement : rien n'est retiré.
ALTER TABLE public.effectif DROP CONSTRAINT IF EXISTS effectif_role_check;
ALTER TABLE public.effectif ADD CONSTRAINT effectif_role_check
  CHECK (role = ANY (ARRAY['admin'::text,'superviseur'::text,'technicien'::text,'magasinier'::text]));

DO $mig$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef('public.engineering_permissions_rpc_v2(text,text,text,text,jsonb,text,text,text)'::regprocedure) INTO d;
  IF position('pm_validation' in d)=0 THEN
    n:=replace(d,$q$'ai_copilot','projets')$q$,$q$'ai_copilot','projets','pm_validation')$q$);
    n:=replace(n,$q$module_name IN ('accueil','stats','ai_copilot')$q$,$q$module_name IN ('accueil','stats','ai_copilot','pm_validation')$q$);
    IF length(n)-length(d)<>32 THEN RAISE EXCEPTION 'engineering_permissions_rpc_v2 : texte inattendu'; END IF;
    EXECUTE n;
  END IF;
END $mig$;
