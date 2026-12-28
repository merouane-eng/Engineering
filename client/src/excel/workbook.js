/* Classeur Excel mis en forme, sans dépendance : partagé par le serveur et le navigateur.
   Le navigateur s'en sert pour exporter exactement ce qui est affiché (filtres compris). */
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
// Les caractères de contrôle collés dans un commentaire rendraient le fichier illisible par Excel.
const esc=value=>String(value??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").slice(0,32000)
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const columnRef=index=>{
  let n=index+1,result="";
  while(n){n--;result=String.fromCharCode(65+n%26)+result;n=Math.floor(n/26);}
  return result;
};

/* Classeur mis en forme (couleurs, colonnes figées, listes de choix, mises en forme conditionnelles).
   Les cellules restent des valeurs (aucune formule dans les cellules). */
const STYLE_INDEX={default:0,title:1,subtitle:2,header:3,headerV:4,body:5,bodyBold:6,ok:7,warn:8,bad:9,empty:10,na:11,meta:12,pct:13,metaLeft:14,legend:15,
  num0:16,num1:17,ratio:18,date:19,text:20,note:21};
const STYLES_XML=XML+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>'+
  '<fonts count="10"><font><sz val="11"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="16"/><color rgb="FF1F3A5F"/><name val="Calibri"/></font>'+
  '<font><i/><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="11"/><color rgb="FF15803D"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="11"/><color rgb="FFB45309"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="11"/><color rgb="FFB91C1C"/><name val="Calibri"/></font>'+
  '<font><sz val="11"/><color rgb="FF94A3B8"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/></font>'+
  '<font><i/><sz val="9"/><color rgb="FF475569"/><name val="Calibri"/></font></fonts>'+
  '<fills count="9"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
  ['FF1F3A5F','FF0F5F73','FFDCFCE7','FFFEF3C7','FFFEE2E2','FFF1F5F9','FFEEF2F7'].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join("")+'</fills>'+
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'+
  '<border>'+['left','right','top','bottom'].map(s=>'<'+s+' style="thin"><color rgb="FFCBD5E1"/></'+s+'>').join("")+'<diagonal/></border></borders>'+
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="22">'+
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
  '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'+
  '<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="bottom" textRotation="90" wrapText="1"/></xf>'+
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="7" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="9" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'+
  '<xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="9" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'+
  '<xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
  // Vraies valeurs Excel : entier, une décimale, pourcentage, date ; puis texte long et remarque.
  [3,164,165,14].map(id=>'<xf numFmtId="'+id+'" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="'+(id===14?"center":"right")+'" vertical="center"/></xf>').join("")+
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'+
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'+
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'+
  '<dxfs count="3">'+
  [['FF15803D','FFDCFCE7'],['FFB45309','FFFEF3C7'],['FFB91C1C','FFFEE2E2']].map(([f,b])=>'<dxf><font><b/><color rgb="'+f+'"/></font><fill><patternFill patternType="solid"><bgColor rgb="'+b+'"/></patternFill></fill></dxf>').join("")+
  '</dxfs></styleSheet>';

export const cellRef=(col,row)=>columnRef(col)+(row+1);
export const STYLED_DXF={ok:0,warn:1,bad:2};

// Fichiers internes du classeur (nom → XML), à compresser par l'appelant.
export function styledEntries(sheets){
  if(!Array.isArray(sheets)||!sheets.length||sheets.length>10)throw new Error("Nombre de feuilles Excel invalide.");
  const entries={},workbookSheets=[],workbookRels=[],overrides=[],names=new Set();
  sheets.forEach((sheet,i)=>{
    const name=String(sheet.name||"Feuille "+(i+1)).replace(/[\\/?*[\]:]/g," ").slice(0,31);
    if(names.has(name))throw new Error("Nom de feuille en double.");
    names.add(name);
    const rows=sheet.rows||[];
    if(rows.length>20001)throw new Error("Feuille trop grande : "+name);
    const width=Math.max(1,...rows.map(r=>r.length));
    if(width>250)throw new Error("Trop de colonnes : "+name);
    const body=rows.map((row,ri)=>{
      const h=sheet.heights?.[ri];
      return '<row r="'+(ri+1)+'"'+(h?' ht="'+h+'" customHeight="1"':"")+'>'+row.map((cell,ci)=>{
        if(cell===null||cell===undefined)return "";
        const obj=typeof cell==="object"?cell:{v:cell};
        const s=STYLE_INDEX[obj.s]??0,ref=columnRef(ci)+(ri+1),attr=' r="'+ref+'"'+(s?' s="'+s+'"':"");
        if(obj.v===null||obj.v===undefined||obj.v==="")return s?'<c'+attr+'/>':"";
        if(typeof obj.v==="number"&&Number.isFinite(obj.v))return '<c'+attr+'><v>'+obj.v+'</v></c>';
        return '<c'+attr+' t="inlineStr"><is><t xml:space="preserve">'+esc(obj.v)+'</t></is></c>';
      }).join("")+'</row>';
    }).join("");
    const fr=sheet.freeze||{};
    const pane=fr.row||fr.col?'<pane'+(fr.col?' xSplit="'+fr.col+'"':"")+(fr.row?' ySplit="'+fr.row+'"':"")+' topLeftCell="'+columnRef(fr.col||0)+((fr.row||0)+1)+'" activePane="'+(fr.row&&fr.col?"bottomRight":fr.row?"bottomLeft":"topRight")+'" state="frozen"/>':"";
    const cols=(sheet.cols||[]).length?'<cols>'+sheet.cols.map((w,ci)=>'<col min="'+(ci+1)+'" max="'+(ci+1)+'" width="'+(Number(w)||10)+'" customWidth="1"/>').join("")+'</cols>':"";
    const merges=(sheet.merges||[]).length?'<mergeCells count="'+sheet.merges.length+'">'+sheet.merges.map(m=>'<mergeCell ref="'+m+'"/>').join("")+'</mergeCells>':"";
    let priority=1;
    const cf=(sheet.conditional||[]).map(c=>'<conditionalFormatting sqref="'+c.sqref+'">'+c.rules.map(r=>
      '<cfRule type="expression" dxfId="'+r.dxf+'" priority="'+(priority++)+'"><formula>'+esc(r.formula)+'</formula></cfRule>').join("")+'</conditionalFormatting>').join("");
    const dv=(sheet.validations||[]).length?'<dataValidations count="'+sheet.validations.length+'">'+sheet.validations.map(v=>
      '<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Valeur invalide" error="'+esc(v.error||"Choisissez une valeur de la liste.")+'"'+
      (v.prompt?' promptTitle="Niveau" prompt="'+esc(v.prompt)+'"':"")+' sqref="'+v.sqref+'"><formula1>"'+esc(v.list)+'"</formula1></dataValidation>').join("")+'</dataValidations>':"";
    const file="xl/worksheets/sheet"+(i+1)+".xml";
    entries[file]=XML+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
      (sheet.tab||sheet.fit?'<sheetPr>'+(sheet.tab?'<tabColor rgb="'+sheet.tab+'"/>':"")+(sheet.fit?'<pageSetUpPr fitToPage="1"/>':"")+'</sheetPr>':"")+
      '<dimension ref="A1:'+columnRef(width-1)+Math.max(1,rows.length)+'"/>'+
      '<sheetViews><sheetView workbookViewId="0"'+(sheet.grid===false?' showGridLines="0"':"")+(i===0?' tabSelected="1"':"")+'>'+pane+'</sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="16"/>'+cols+'<sheetData>'+body+'</sheetData>'+
      (sheet.autoFilter?'<autoFilter ref="'+sheet.autoFilter+'"/>':"")+merges+cf+dv+
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'+
      '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
    workbookSheets.push('<sheet name="'+esc(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>');
    workbookRels.push('<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>');
    overrides.push('<Override PartName="/'+file+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
  });
  const n=sheets.length;
  workbookRels.push('<Relationship Id="rId'+(n+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>');
  entries["xl/styles.xml"]=STYLES_XML;
  entries["xl/workbook.xml"]=XML+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+workbookSheets.join("")+'</sheets></workbook>';
  entries["xl/_rels/workbook.xml.rels"]=XML+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+workbookRels.join("")+'</Relationships>';
  entries["[Content_Types].xml"]=XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+overrides.join("")+'</Types>';
  entries["_rels/.rels"]=XML+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  return entries;
}

/* ---------- Rapports : feuilles de synthèse et de détail ---------- */
const DAY=86400000;
// Date AAAA-MM-JJ → numéro de jour Excel, pour que les dates se trient et se filtrent.
export const excelDate=value=>{
  const day=String(value||"").slice(0,10),ms=/^\d{4}-\d{2}-\d{2}$/.test(day)?Date.parse(day+"T00:00:00Z"):NaN;
  return Number.isFinite(ms)?Math.round(ms/DAY)+25569:null;
};
const typedCell=(value,type)=>{
  if(type==="date"){const serial=excelDate(value);return serial===null?{v:value||"",s:"body"}:{v:serial,s:"date"};}
  if(["num0","num1","ratio"].includes(type))return {v:value===null||value===undefined||value===""||!Number.isFinite(Number(value))?"":Number(value),s:type};
  return {v:value??"",s:type||"body"};
};
/** Tableau : columns = [libellé, valeur(row), type, largeur]. Types : body, bodyBold, text, num0, num1, ratio, date. */
export function tableSheet({name,tab,columns,rows}){
  return {name,tab,fit:true,freeze:{row:1},cols:columns.map(c=>c[3]||14),heights:{0:32},
    autoFilter:"A1:"+cellRef(columns.length-1,rows.length),
    rows:[columns.map(c=>({v:c[0],s:"header"})),...rows.map(row=>columns.map(c=>typedCell(c[1](row),c[2])))]};
}
/** Synthèse : titre, lignes de contexte, puis un tableau [libellé, unité, type, valeur, valeur précédente, écart, type de l'écart, remarque]. */
export function summarySheet({name,tab,title,context,headers,items,notes=[]}){
  const width=headers.length,wide=row=>"A"+(row+1)+":"+cellRef(width-1,row);
  const rows=[[{v:title,s:"title"}],...context.map(v=>[{v,s:"subtitle"}]),[],headers.map(v=>({v,s:"header"}))];
  for(const [label,unit,type,value,previous,delta,deltaType,note] of items)
    rows.push([{v:label,s:"bodyBold"},{v:unit,s:"empty"},typedCell(value,type),typedCell(previous,type),typedCell(delta,deltaType),{v:note||"",s:"text"}]);
  const first=rows.length+1;
  rows.push([],...notes.map(v=>[{v,s:"note"}]));
  const merged=[...Array(context.length+1).keys(),...notes.map((_,i)=>first+i)];
  return {name,tab,fit:true,grid:false,rows,cols:[32,10,16,18,14,58],heights:{0:26,...Object.fromEntries(notes.map((_,i)=>[first+i,32]))},merges:merged.map(wide)};
}

const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let n=0;n<8;n++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=data=>{let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
/** Archive ZIP sans compression (le navigateur n'a pas de compression synchrone). */
export function zipEntries(entries){
  const text=new TextEncoder(),local=[],central=[];let offset=0,centralSize=0;
  const block=(size,fields)=>{const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);
    for(const [at,value,long] of fields)long?view.setUint32(at,value,true):view.setUint16(at,value,true);return bytes;};
  for(const [name,content] of Object.entries(entries)){
    const path=text.encode(name),data=text.encode(content),crc=crc32(data);
    local.push(block(30,[[0,0x04034b50,1],[4,20],[12,33],[14,crc,1],[18,data.length,1],[22,data.length,1],[26,path.length]]),path,data);
    central.push(block(46,[[0,0x02014b50,1],[4,20],[6,20],[14,33],[16,crc,1],[20,data.length,1],[24,data.length,1],[28,path.length],[42,offset,1]]),path);
    offset+=30+path.length+data.length;centralSize+=46+path.length;
  }
  const count=Object.keys(entries).length,parts=[...local,...central,block(22,[[0,0x06054b50,1],[8,count],[10,count],[12,centralSize,1],[16,offset,1]])];
  const out=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let at=0;
  for(const part of parts){out.set(part,at);at+=part.length;}
  return out;
}
/** Télécharge le classeur (navigateur seulement). */
export function downloadXlsx(fileName,sheets){
  const url=URL.createObjectURL(new Blob([zipEntries(styledEntries(sheets))],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const a=document.createElement("a");a.href=url;a.download=fileName;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
