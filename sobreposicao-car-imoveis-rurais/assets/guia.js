(function(){'use strict';const $=id=>document.getElementById(id); const textOf=el=>el?.textContent||''; function copyText(s){if(navigator.clipboard&&window.isSecureContext){return navigator.clipboard.writeText(s)}const ta=document.createElement('textarea');ta.value=s;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();try{document.execCommand('copy')}finally{ta.remove()}return Promise.resolve()}function announce(btn,promise){const old=btn.textContent;Promise.resolve(promise).then(()=>{btn.textContent='Copiado ✓';setTimeout(()=>btn.textContent=old,1700)}).catch(()=>{btn.textContent='Não foi possível copiar';setTimeout(()=>btn.textContent=old,1800)})} const checks=Array.from(document.querySelectorAll('.check-item')); const update=()=>{const n=checks.filter(x=>x.checked).length;const pct=100*n/checks.length;$('progressFill').style.width=pct+'%';$('checkProgress').setAttribute('aria-valuenow',String(pct));$('checkCount').textContent=n+' de '+checks.length+' itens verificados'};checks.forEach(x=>x.addEventListener('change',update));$('copyChecklist').addEventListener('click',e=>{const missing=checks.filter(x=>!x.checked).map(x=>'- '+x.nextElementSibling.textContent).join('\n');announce(e.currentTarget,copyText('Itens pendentes:\n'+(missing||'Nenhum item pendente')))});$('resetChecklist').addEventListener('click',()=>{checks.forEach(x=>x.checked=false);update()});$('printPage').addEventListener('click',()=>window.print());update();const BR=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2,minimumFractionDigits:2}); const data={borda:'Uma faixa estreita pode refletir diferença no desenho da divisa. Compare versões dos perímetros, memorial descritivo, levantamento de campo e os documentos do imóvel. Não é automaticamente um conflito de domínio.',grande:'Uma interseção interior expressiva exige avaliar se os cadastros descrevem o mesmo terreno ou se houve parcelamento, atualização incompleta ou outra situação. Solicite os perímetros originais e avaliação técnica.',publica:'A sobreposição com unidade de conservação, floresta pública, terra indígena ou outro território pode ter rito próprio. Consulte as bases oficiais e o órgão competente antes de qualquer retificação.'};let current='borda';function updateOverlap(){const a=Number($('areaA').value),b=Number($('areaB').value),i=Number($('areaI').value);let msg='';if(!(a>0&&b>0&&i>=0)||i>Math.min(a,b)){msg='Informe áreas positivas; a interseção deve ser menor ou igual à área de cada imóvel.';$('pctA').textContent='—';$('pctB').textContent='—'}else{$('pctA').textContent=BR.format(100*i/a)+'%';$('pctB').textContent=BR.format(100*i/b)+'%';const context={divisa:'Compare a geometria da faixa e os levantamentos de divisa.',interior:'Confira se a interseção atinge parte expressiva do imóvel ou estruturas relevantes.',protegida:'Consulte o órgão competente e a categoria territorial envolvida.'}[$('overlapContext').value];msg=`Interseção: ${BR.format(i)} ha. ${context} Percentuais não são classificação de legalidade.`}$('overlapMessage').textContent=msg}['areaA','areaB','areaI','overlapContext'].forEach(id=>$(id).addEventListener('input',updateOverlap));$('resetOverlap').addEventListener('click',()=>{$('areaA').value='240';$('areaB').value='30';$('areaI').value='6';$('overlapContext').value='divisa';updateOverlap()});$('copyOverlap').addEventListener('click',e=>announce(e.currentTarget,copyText(['Simulação de sobreposição CAR (não é consulta oficial)','Área A: '+$('areaA').value+' ha','Área B: '+$('areaB').value+' ha','Interseção: '+$('areaI').value+' ha','Percentual A: '+$('pctA').textContent,'Percentual B: '+$('pctB').textContent,$('overlapMessage').textContent].join('\n'))));document.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>{current=b.dataset.case;document.querySelectorAll('[data-case]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));$('case-result').textContent=data[current]}));$('case-result').textContent=data[current];updateOverlap();})();

// Funcionalidades complementares: sem rede, armazenamento ou consulta SICAR.
(function(){'use strict';
const q=id=>document.getElementById(id);
const search=q('v2GlossarySearch');
if(search){const cards=Array.from(q('v2GlossaryItems').querySelectorAll('article'));const count=q('v2GlossaryCount');const filter=()=>{const term=search.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();let n=0;cards.forEach(card=>{const body=card.textContent.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const match=body.includes(term);card.hidden=!match;if(match)n++});count.textContent=n+' de '+cards.length+' conceitos exibidos'};search.addEventListener('input',filter);filter()}
if(q('v2Print'))q('v2Print').addEventListener('click',()=>window.print());
if(q('v2Download'))q('v2Download').addEventListener('click',()=>{
 const lines=['TerraCheck | Resumo demonstrativo - '+new Date().toLocaleString('pt-BR'),document.title,'','Este arquivo nao equivale a consulta SICAR, parecer juridico ou laudo ambiental.','','CHECKLIST'];
 document.querySelectorAll('.check-item').forEach(el=>lines.push((el.checked?'[x] ':'[ ] ')+el.nextElementSibling.textContent.trim()));
 if(q('areaA')){lines.push('','SIMULACAO DE SOBREPOSICAO','Area do imovel (ha): '+q('areaA').value,'Area do outro CAR (ha): '+q('areaB').value,'Intersecao informada (ha): '+q('areaI').value,'Percentual A: '+q('pctA').textContent,'Percentual B: '+q('pctB').textContent,'Observacao: '+q('overlapMessage').textContent)}
 if(q('carStatus')){lines.push('','SITUACAO INFORMADA (NAO VERIFICADA)','Situacao: '+q('carStatus').selectedOptions[0].text,'Condicao: '+q('carStage').selectedOptions[0].text,'Orientacao: '+q('status-result').textContent)}
 const blob=new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='terracheck-resumo-'+(q('areaA')?'sobreposicao-car':'situacao-car')+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
});
const a=q('mapLayerA'),b=q('mapLayerB'),i=q('mapLayerI'),shift=q('mapShift');
if(a&&b&&i&&shift){
 // Interseção geométrica apenas em coordenadas do desenho SVG, NÃO em hectares.
 const polyA=[[80,50],[312,42],[377,127],[335,257],[128,290],[64,174]];
 const polyB=[[247,84],[451,69],[494,190],[407,281],[244,237],[207,136]];
 function signedArea(poly){let v=0;for(let k=0;k<poly.length;k++){const p=poly[k],n=poly[(k+1)%poly.length];v+=p[0]*n[1]-n[0]*p[1]}return v/2}
 function intersect(subject,clip){
  let output=subject.slice();const direction=signedArea(clip)>=0?1:-1;
  for(let j=0;j<clip.length;j++){
   const c=clip[j],d=clip[(j+1)%clip.length],input=output;output=[];
   const cross=p=>direction*((d[0]-c[0])*(p[1]-c[1])-(d[1]-c[1])*(p[0]-c[0]));
   const edge=(p,t)=>{const vp=cross(p),vt=cross(t),factor=vp/(vp-vt);return [p[0]+factor*(t[0]-p[0]),p[1]+factor*(t[1]-p[1])]};
   for(let k=0;k<input.length;k++){
    const curr=input[k],prev=input[(k+input.length-1)%input.length];const inside=cross(curr)>=-1e-8,prevIn=cross(prev)>=-1e-8;
    if(inside){if(!prevIn)output.push(edge(prev,curr));output.push(curr)}
    else if(prevIn)output.push(edge(prev,curr));
   }
   if(!output.length)break;
  }
  return output;
 }
 const update=()=>{
  const amount=Number(shift.value),moved=polyB.map(([x,y])=>[x+amount,y]);
  const overlap=intersect(polyA,moved);
  q('v2ParcelA').style.display=a.checked?'':'none';q('v2ParcelB').style.display=b.checked?'':'none';
  q('v2ParcelB').setAttribute('transform','translate('+amount+' 0)');
  q('v2Intersection').style.display=i.checked&&a.checked&&b.checked&&overlap.length>=3?'':'none';
  q('v2Intersection').querySelector('path').setAttribute('d',overlap.length>=3?'M'+overlap.map(([x,y])=>x.toFixed(1)+' '+y.toFixed(1)).join('L')+'Z':'');
  q('mapShiftValue').textContent=amount;
 };
 [a,b,i,shift].forEach(el=>el.addEventListener('input',update));update()
}
const statusData={
 ativo:['Cadastro ativo','Conferir a condição da análise e a documentação declarada. Ativo não significa que a geometria ou a Reserva Legal foram integralmente validadas.','Demonstrativo atualizado, código CAR e dados do imóvel.'],
 pendente:['Cadastro pendente','Ler a notificação ou motivo da pendência, checar prazos e obter orientação do órgão estadual. A causa pode ser geométrica, documental ou ambiental.','Demonstrativo, comunicações, documentos exigidos e protocolo.'],
 suspenso:['Suspensão informada','Confirmar se o termo aparece na fonte oficial consultada, identificar ato, causa e efeitos. Nem todo passivo ambiental gera suspensão imediata.','Documento oficial, fundamento da suspensão, exigências e acompanhamento.'],
 cancelado:['Cadastro cancelado','Investigar a razão do cancelamento antes de qualquer compra, financiamento ou tentativa de nova inscrição. Evite tratar cancelamento como simples atraso administrativo.','Demonstrativo, histórico, manifestação do órgão e documentação da área.']
};
const statusButtons=Array.from(document.querySelectorAll('[data-v2-status]'));
if(statusButtons.length){const set=v=>{statusButtons.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.v2Status===v)));const d=statusData[v];q('v2StatusResult').replaceChildren();const title=document.createElement('strong');title.textContent=d[0];q('v2StatusResult').append(title);[d[1],'Documentos sugeridos: '+d[2]].forEach(t=>{const p=document.createElement('p');p.textContent=t;q('v2StatusResult').append(p)});if(q('carStatus')){q('carStatus').value=v;q('carStatus').dispatchEvent(new Event('change',{bubbles:true}))}};statusButtons.forEach(el=>el.addEventListener('click',()=>set(el.dataset.v2Status)));set('ativo')}
})();
