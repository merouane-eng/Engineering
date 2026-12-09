import test from "node:test";
import assert from "node:assert/strict";
import {filterCriticalMachines,machineAllowedForEntry,postgrestInList} from "../server/operatingCritical.js";

const machines=[{tag:"A1",unite:"U1"},{tag:"A2",unite:"U1"},{tag:"B1",unite:"U2"},{tag:"B2",unite:"U2"}];

test("sans machine critique, toutes les machines restent proposées",()=>{
  assert.deepEqual(filterCriticalMachines(machines,[]).map(m=>m.tag),["A1","A2","B1","B2"]);
});
test("une localisation configurée ne propose que ses machines critiques",()=>{
  assert.deepEqual(filterCriticalMachines(machines,new Set(["A2"])).map(m=>m.tag),["A2","B1","B2"]);
  assert.equal(machineAllowedForEntry({tag:"A1",unite:"U1"},machines,["A2"]),false);
  assert.equal(machineAllowedForEntry({tag:"A2",unite:"U1"},machines,["A2"]),true);
  assert.equal(machineAllowedForEntry({tag:"B1",unite:"U2"},machines,["A2"]),true);
});
test("liste PostgREST échappée",()=>{
  assert.equal(postgrestInList(['A,1','B"2']),'("A,1","B\\"2")');
});
