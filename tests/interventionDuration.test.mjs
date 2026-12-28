import test from "node:test";
import assert from "node:assert/strict";
import {interventionMinutes,endsBeforeStart,isLongIntervention,durationLabel} from "../client/src/failure/interventionDuration.js";

test("WO 8997 : une fin 25 jours après le début demande confirmation",()=>{
  assert.equal(interventionMinutes("2026-11-15T07:40","2026-12-10T08:40"),36060);
  assert.equal(isLongIntervention("2026-11-15 07:40","2026-12-10 08:40"),true);
  assert.equal(durationLabel(36060),"601 h");
  assert.equal(durationLabel(1482),"24 h 42 min");
});
test("24 h pile et une durée normale passent sans alerte",()=>{
  assert.equal(isLongIntervention("2026-12-01T08:00","2026-12-02T08:00"),false);
  assert.equal(isLongIntervention("2026-12-01T08:00","2026-12-02T08:01"),true);
  assert.equal(endsBeforeStart("2026-12-01T08:00","2026-12-01T08:00"),false);
});
test("WO 009163 : une fin avant le début est refusée",()=>{
  assert.equal(endsBeforeStart("2026-12-09 22:45","2026-12-09 00:24"),true);
  assert.equal(isLongIntervention("2026-12-09 22:45","2026-12-09 00:24"),false);
});
test("Date absente ou illisible : aucune alerte",()=>{
  for(const end of ["",null,"2026-12-09"]){assert.equal(interventionMinutes("2026-12-09 10:00",end),null);assert.equal(endsBeforeStart("2026-12-09 10:00",end),false);}
});
