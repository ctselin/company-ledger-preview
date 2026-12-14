const vatChoices=['待確認','只記內帳','電子發票','三聯式發票','普通收據（進貨費用）']
function taxFields(x){
 if(company)return ''
 return select('401 憑證', 'vat',x.vat,vatChoices)+select('進項處理','deduct',x.deduct,['待確認','可扣抵費用','不可扣抵費用'])+field('發票日期（預設同帳目）','issue',x.issue,'type=date')+'<p>以發票日期歸期。固定資產、折讓或其他特殊交易請留待確認。</p>'
}
function compute401(items,profile,year,period,carry){
 const {id,reg}=profile,issues=[],lines=[],seen=new Set(),v=Array(113).fill(0)
 const digits=(n,l)=>{if(!Number.isSafeInteger(n)||n<0||String(n).length>l)throw Error('金額或欄位超出規格');return String(n).padStart(l,'0')}
 const num8=s=>/^\d{8}$/.test(s)
 if(!num8(id)||!/^\d{9}$/.test(reg))issues.push('請於帳本設定填入 8 碼統編及 9 碼稅籍編號')
 let skipped=0
 for(const x of items){
 const date=x.issue||x.date
 if(+date.slice(0,4)!==year||Math.floor((+date.slice(5,7)-1)/2)!==period)continue
 const label=x.date+' '+x.desc+' · ',sale=x.type==='收入',e=x.vat===vatChoices[2],net=(x.amt-x.tax)/100,tax=x.tax/100
 if(x.vat==='只記內帳'){skipped++;continue}
 if(x.vat===vatChoices[4]&&!sale&&!tax){v[70]+=net;continue}
 if(!e&&x.vat!==vatChoices[3]){issues.push(label+'請確認憑證類型');continue}
 const inv=(x.invoice||'').toUpperCase().replace(/[-\s]/g,'')
 if(!/^[A-Z]{2}\d{8}$/.test(inv)||!num8(x.pid)||x.pid===id){issues.push(label+'請核對發票號碼及對方統編');continue}
 if(seen.has(inv)){issues.push(label+'發票重複');continue}seen.add(inv)
 if(!Number.isInteger(net)||net<=0||Math.round(net/20)!==tax){issues.push(label+'請核對 5% 稅額或改用官方軟體處理');continue}
 const ded=sale?' ':x.deduct==='可扣抵費用'?'1':x.deduct==='不可扣抵費用'?'3':''
 if(!ded){issues.push(label+'請確認扣抵資格');continue}
 if(sale){v[8]++;v[e?10:9]+=net;v[e?16:15]+=tax}
 else{v[70]+=net;if(ded==='1'){v[e?52:50]+=net;v[e?62:60]+=tax}}
 const code=(sale?'3':'2')+(e?'5':'1')
 lines.push(code+reg+digits(lines.length+1,7)+digits(year-1911,3)+date.slice(5,7)+(sale?x.pid+id:id+x.pid)+inv+digits(net,12)+'1'+digits(tax,10)+ded+' '.repeat(8))
 }
 v[47]=v[14]=v[9]+v[10];v[86]=v[82]=v[20]=v[15]+v[16]
 v[58]=v[50]+v[52];v[87]=v[68]=v[60]+v[62]
 v[88]=carry;v[90]=v[87]+carry;v[91]=Math.max(0,v[86]-v[90]);v[95]=v[92]=Math.max(0,v[90]-v[86])
 function tet(person){
 if(issues.length)throw Error('仍有待核對資料')
 const fields=['1','00000000',id,digits(year-1911,3)+digits(period*2+2,2),'1',reg,'0',digits(v[8],10)]
 const short=[15,16,17,18,19,20,33,35,37,39,41,44,46,73,108,109,110,112]
 for(let i=9;i<=112;i++){
 if(i===96){fields.push('1',person.city,'1',person.identity,person.agent.trim(),person.area,person.tel,person.ext,'');i=104;continue}
 if(i===72){fields.push('000');continue}
 let s=digits(v[i],short.includes(i)||i>=60&&i<=69||i>=78&&i<=95?10:12)
 fields.push(s.slice(0,-1)+'{ABCDEFGHI'[Number(s.slice(-1))])
 }
 if(fields.length!==112||fields.some(s=>/[|\r\n]/.test(s)))throw Error('申報資料格式錯誤')
 return fields.join('|')
 }
 return {v,issues,lines,skipped,tet}
}
function downloadTax(name,content){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));a.download=book.id+'.'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function vatPanel(){
 if(company||+$('period').value<0)return alert('請先選擇台灣帳本及雙月期別。')
 if(sample)return alert('示範帳不能申報。請先到設定連接私人帳本或儲存公司資料。')
 const y=+$('year').value,p=+$('period').value
 if(y<2024||y>9999||!Number.isInteger(y))return alert('請選擇有效年度（2024 年起）')
 const period=y+' 年 '+(2*p+1)+'–'+(2*p+2)+' 月'
 $('modal').innerHTML='<form autocomplete=off><h2 class=wide>401 核對 · '+period+'</h2><p class=wide>按發票日期彙整，忽略搜尋條件。限單一機構自行按期申報、國內 5% 一般應稅三聯式與電子發票。含固定資產、作廢、折讓、境外勞務或特殊交易請改用官方軟體。</p>'+field('上期留抵（108）','carry',0,'type=number min=0 required')+'<button type=button onclick="this.closest(\'dialog\').close()">返回帳本</button><div class=wide id=summary401></div><div id=taxFiles class=wide><p>測試匯入檔，尚未經官方軟體驗證。下載後請先審核，無法直接送件。</p><button type=button id=txt>下載進銷項 TXT</button><details><summary>產生 401 申報書 TET_U</summary><p>申報人資訊只在此處使用，不存至 GitHub。縣市代碼依財政部附件七填寫。</p>'+field('縣市代碼','city','','required pattern="[A-Z]"')+field('申報人姓名','agent','','required maxlength=12')+field('申報人身分證字號','identity','','required pattern="[A-Z][A-Z0-9][0-9]{8}"')+field('電話區碼','area','','required pattern="[0-9]{2,4}"')+field('電話','tel','','required pattern="[0-9]{5,11}"')+field('分機','ext','','pattern="[0-9]{0,5}"')+'<button class=primary>下載 401 草稿</button></details></div></form>'
 const f=$('modal').querySelector('form')
 function update(){
 const r=compute401(data,book,y,p,+f.elements.carry.value)
 $('summary401').innerHTML='<p>已列發票 '+r.lines.length+' 張 · 僅內帳 '+r.skipped+' 筆 · 待核對 '+r.issues.length+' 項</p>'+r.issues.map(s=>'<p style="color:#ae542b">'+esc(s)+'</p>').join('')+[[14,'應稅銷售額 21'],[20,'銷項稅額 22'],[70,'進貨費用 48'],[87,'可扣抵稅額 107'],[91,'預估應繳 111'],[95,'累積留抵 115']].map(([i,t])=>'<div class=row style="padding:6px 0">'+t+'<strong>'+money(r.v[i]*100)+'</strong></div>').join('')
 $('taxFiles').hidden=!!r.issues.length||!f.elements.carry.validity.valid
 $('txt').disabled=!r.lines.length
 return r
 }
 f.oninput=update;update()
 $('txt').onclick=()=>{const r=update();if(!r.issues.length)downloadTax('TXT',r.lines.join('\r\n'))}
 f.onsubmit=e=>{e.preventDefault();try{const r=update();if(confirm(period+'，請確認所有憑證及上期留抵已核對，且無其他應申報項目。'))downloadTax('TET_U',r.tet(Object.fromEntries(new FormData(f))))}catch(e){alert(e.message)}}
 $('modal').showModal()
}
