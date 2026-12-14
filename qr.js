// 台灣電子發票證明聯左側 QR Code：字軌號碼、民國日期、隨機碼、銷售額與總額（16 進位）、買賣方統編
function parseInvoiceQr(text){
 const m=text.match(/^([A-Z]{2}\d{8})(\d{3})(\d\d)(\d\d)\d{4}([0-9a-f]{8})([0-9a-f]{8})(\d{8})(\d{8})/i)
 if(!m)return null
 const date=+m[2]+1911+'-'+m[3]+'-'+m[4],d=new Date(date),sales=parseInt(m[5],16),total=parseInt(m[6],16)
 if(isNaN(d)||!d.toISOString().startsWith(date)||!total)return null
 const buyer=m[7]==='00000000'?'':m[7]
 // 未打統編或無法分離稅項時，條碼不含可靠稅額
 return {invoice:m[1].toUpperCase(),date,total,tax:buyer&&sales&&sales<total?total-sales:null,buyer,seller:m[8]}
}
async function readInvoices(img){
 await img.decode()
 const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight
 const g=c.getContext('2d');g.drawImage(img,0,0)
 // 使用站內 wasm，避免預設的外部 CDN
 ZXingWASM.prepareZXingModule({overrides:{locateFile:f=>new URL('ocr/'+f,location.href).href}})
 const codes=await ZXingWASM.readBarcodes(g.getImageData(0,0,c.width,c.height),{formats:['QRCode'],tryHarder:true,maxNumberOfSymbols:16})
 const found=new Map()
 for(const x of codes){const q=x.isValid&&parseInvoiceQr(x.text);if(q)found.set(q.invoice,q)}
 return [...found.values()]
}
// 新帳目直接帶入；已有或手動填寫的值不覆蓋，只列出差異
function fillInvoice(f,q,x){
 const sale=!!book.id&&q.seller===book.id,ours=sale||!book.id||q.buyer===book.id
 const type=sale?'收入':'支出',pid=sale?q.buyer:q.seller
 const known=pid&&data.findLast(y=>y.pid===pid&&y.type===type&&y.party)
 const values={date:q.date,type,amt:q.total,tax:q.tax,invoice:q.invoice,pid,vat:q.buyer&&ours?'電子發票':null,party:known?.party,cat:known?.cat}
 const labels={date:'日期',type:'收支',amt:'總額',tax:'稅額',invoice:'發票號碼',pid:'對方統編'},notes=[]
 const norm=s=>String(s).replace(/[-\s]/g,'').toUpperCase()
 for(const [k,val] of Object.entries(values)){
 const el=f.elements.namedItem(k)
 if(val==null||val==='')continue
 if(el.dataset.manual&&el.value||x.date&&el.value&&el.value!=='待確認'){
 if(labels[k]&&norm(el.value)!==norm(val))notes.push(labels[k]+'目前為 '+el.value+'，QR Code 為 '+val)
 }else el.value=val
 }
 if(!q.buyer)notes.push('此發票未打買方統編，請確認稅額與憑證類型')
 else{
 if(q.tax==null)notes.push('QR Code 未含稅額，請依收據填寫')
 if(!ours)notes.push('買方統編 '+q.buyer+' 與本公司不符')
 else if(!book.id)notes.push('買方統編為 '+q.buyer+'，請確認是本公司')
 }
 if(data.some(y=>y!==x&&y.invoice&&norm(y.invoice)===q.invoice))notes.push('此發票號碼已在帳本中')
 return '已讀取電子發票 QR Code。'+(notes.length?'請注意：'+notes.join('；')+'。':'')+'請填寫摘要，並核對交易對象與類別。'
}
