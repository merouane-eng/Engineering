import React from "react";
import { groupLocalisations, localisationName } from "./locationModel.js";

/* Options d'une liste de localisations, regroupées et ordonnées par groupe métier
   (Stérile, OSD, Électricité, Instrumentation, Climatisation, Services généraux,
   Microbiologie, QC, Utilities). */
export default function LocalisationOptions({ codes, withSite = true, label }) {
  return groupLocalisations(codes).map(group => <optgroup key={group.id} label={group.label}>
    {group.items.map(code => <option key={code} value={code}>{label ? label(code) : localisationName(code, { withSite })}</option>)}
  </optgroup>);
}
