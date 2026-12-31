// Régénère server/neonSchema.js et neon/schema.sql à partir de la structure Supabase.
// Usage : node neon/build-schema.mjs <fichier JSON>, où le fichier contient le résultat de
// neon/extract-ddl.sql exécuté sur Supabase (objet { seqs, tables, cons, idx, fns, views, trg, own }).
import fs from "fs";
import {buildNeonSchema} from "../server/neonSchemaBuild.js";

const input=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const d=input.ddl||input;
const {before,after,fns}=buildNeonSchema(d);
const stamp=new Date().toISOString().slice(0,10);
fs.writeFileSync("server/neonSchema.js",`// Structure de la base SOPHAL GMAO pour Neon, extraite de Supabase le ${stamp} (schémas public et
// engineering_private). « before » : avant la copie des données ; « after » : clés étrangères et
// déclencheurs, ajoutés après la copie (un déclencheur ne doit pas modifier les lignes copiées).
// Généré par neon/build-schema.mjs : ne pas modifier à la main.
export const NEON_SCHEMA_BEFORE=${JSON.stringify(before,null,0)};
export const NEON_SCHEMA_AFTER=${JSON.stringify(after,null,0)};
`);
fs.writeFileSync("neon/schema.sql","-- Copie lisible de server/neonSchema.js (structure Neon).\nSET search_path = public, extensions;\n"+[...before,...after].join(";\n\n")+";\n");
console.log("avant",before.length,"après",after.length,"tables",(d.tables||[]).length,"fonctions",fns);
