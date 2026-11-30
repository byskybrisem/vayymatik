// Maintenance command. Topic builds only read registry names and serialized props.
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const engine=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(engine);
const cfg=ts.readConfigFile(path.join(engine,'tsconfig.json'),ts.sys.readFile);
const parsed=ts.parseJsonConfigFileContent(cfg.config,ts.sys,engine);
const program=ts.createProgram(parsed.fileNames,parsed.options),checker=program.getTypeChecker();
const registry=program.getSourceFile(path.join(engine,'src/three/registry.tsx'));
const groups={
  'insan':['character','anatomy'], 'mekanik':['dropBench','elevator','rotor-section'],
  'araç':['car','fighterJet'], 'gezegen':['planet'], 'yapı':['city','room','tower','factory-bay'],
  'kesit':['earthCut','underground-section'], 'efekt':['dust','lightCone','glow','moneySwirl','sky','water-baffle','fracture','fire-plume'],
};
const uses={anatomy:'İnsan anatomisi, gövde ve iskelet',character:'Yüz ifadesi ve hareketli insan',fighterJet:'Jet uçağı dış görünümü',elevator:'Kabin, halat ve karşı ağırlık',earthCut:'Dünya katmanları ve tünel',planet:'Satürn halkaları ve gezegenler','tape-measure':'Şerit metre kancası, iç ve dış ölçüm','fire-plume':'Alev ve duman hacmi','water-baffle':'Su ve engel etkileşimi'};
const rows=[];
function add(name,file,parameters){
  const category=Object.keys(groups).find(k=>groups[k].includes(name))??'nesne';
  rows.push({name,category,purpose:uses[name]??name.replaceAll('-',' ')+' sahne bileşeni',parameters,path:file});
}
for(const stmt of registry.statements){
  if(!ts.isVariableStatement(stmt))continue;
  for(const decl of stmt.declarationList.declarations){
    if(decl.name.getText(registry)!=='OBJECTS')continue;
    for(const prop of decl.initializer.properties){
      const sym=checker.getAliasedSymbol(checker.getSymbolAtLocation(prop.initializer));
      const sig=checker.getTypeAtLocation(prop.initializer).getCallSignatures()[0];
      const params=checker.getTypeOfSymbolAtLocation(sig.parameters[0],prop);
      const fields=Object.fromEntries(params.getProperties().map(p=>[
        p.name+(p.flags&ts.SymbolFlags.Optional?'?':''),checker.typeToString(checker.getTypeOfSymbolAtLocation(p,prop))
      ]));
      add(prop.name.text,path.relative(root,sym.valueDeclaration.getSourceFile().fileName),fields);
    }
  }
}
const catalog=JSON.parse(fs.readFileSync(path.join(root,'vayy/studio/assets.json')));
for(const [name,spec] of Object.entries(catalog)){
  add(name,'vayy/studio/'+spec.dependencies[0],spec.parameters);
}
rows.sort((a,b)=>a.name.localeCompare(b.name,'en'));
fs.writeFileSync(path.join(root,'assets/index.jsonl'),rows.map(x=>JSON.stringify(x)).join('\n')+'\n');
