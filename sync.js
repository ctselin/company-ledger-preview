const apiRoot='https://api.github.com/repos/ctselin/company-ledger-data'
let token='',cloud=null,busy=false,rejected=false
// 金鑰只在使用者勾選後存於此裝置，連線成功才寫入
const tokenKey='dual-ledger-token'
const savedToken=()=>{try{return localStorage.getItem(tokenKey)||''}catch{return ''}}
const keepToken=t=>{try{t?localStorage.setItem(tokenKey,t):localStorage.removeItem(tokenKey)}catch{}}
const encode=val=>btoa(unescape(encodeURIComponent(JSON.stringify(val))))
async function git(path='',body,raw=false,method=body?'PUT':'GET'){
 const r=await fetch(apiRoot+path,{method,cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json'},body:body?JSON.stringify(body):undefined})
 if(r.status===401){rejected=true;throw Error('GitHub 未接受金鑰。可重新整理再試，或按「連接私人帳本」輸入新金鑰。')}
 if(!r.ok)throw Error(r.status===409?'帳本已更新，請重新整理後再編輯。':'GitHub '+r.status+'，請檢查網路、金鑰與權限。')
 return raw?r.blob():r.json()
}
async function locked(fn){
 if(busy)return
 busy=true
 const f=document.querySelector('dialog form')
 document.querySelector('main').inert=document.querySelector('header').inert=true
 if(f)f.inert=true
 try{return await fn()}catch(e){alert(e.message||'連線失敗')}
 finally{busy=false;if(f)f.inert=false;document.querySelector('main').inert=document.querySelector('header').inert=false}
}
document.querySelector('dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault()})
function connect(){
 if(cloud){
 if(confirm('中斷私人帳本並清除此裝置記住的金鑰，回到本機資料？')){keepToken('');token='';cloud=null;loadBook()}return}
 // 被拒絕時保留金鑰，但改為開啟視窗讓使用者可換新
 if(savedToken()&&!rejected)return resume()
 form('連接私人帳本','<p class=wide>僅授權 ctselin/company-ledger-data 的 Contents 讀寫。請勿把金鑰傳到聊天。</p><label class=wide>GitHub 細粒度權杖<input type=password autocomplete=off name=pat required></label><label class=wide><input type=checkbox name=keep checked style="display:inline;width:auto;margin:0 8px 0 0">在這台裝置記住金鑰，下次自動連線（共用電腦請取消勾選）</label><p class=wide>本機帳目不會自動合併。雲端帳目與附件會保留 Git 版本歷史。</p>',v=>refresh(v.pat.trim(),!!v.keep))
}
async function resume(){
 if(!savedToken())return
 $('linkBook').textContent='連線中…'
 await refresh(savedToken())
 if(!cloud)render()
}
async function readBook(k){
 const path='/contents/'+k+'.json',r=await git(path)
 const encoded=r.content||(await git('/git/blobs/'+r.sha)).content
 const book=JSON.parse(decodeURIComponent(escape(atob(encoded))))
 if(!Array.isArray(book.items))throw Error('帳本格式有誤')
 return {book,path,sha:r.sha}
}
async function refresh(t=token,keep){
 return locked(async()=>{
 token=t
 if(!(await git()).private)throw Error('資料庫必須為私人')
 const pair=await Promise.all(['tw','us'].map(readBook))
 cloud=pair;rejected=false
 if(keep!==undefined)keepToken(keep?t:'')
 $('modal').close();$('modal').innerHTML='';loadBook()
 })
}
async function remoteSave(next){
 return locked(async()=>{
 const c=cloud[company]
 if(!(await git()).private)throw Error('資料庫必須為私人')
 const result=await git(c.path,{message:'Update ledger',content:encode(next),sha:c.sha})
 c.sha=result.content.sha;c.book=next
 $('modal').close();loadBook();return true
 })
}
async function remotePhoto(id,action,src){
 if(!new RegExp('^'+company+'-[a-f0-9-]{36}$').test(id))throw Error('附件編號錯誤')
 const path='/contents/photos/'+id
 if(action==='put'){
 if(!(await git()).private)throw Error('資料庫必須為私人')
 return git(path,{message:'Archive receipt',content:src.split(',')[1]})}
 if(action==='delete')return locked(async()=>{
 try{
 // 存檔回應可能遺失，先確認最新帳本沒有引用再刪
 const {book}=await readBook(id[0]==='1'?'us':'tw')
 if(book.items.some(x=>x.photoId===id))return
 const {sha}=await git(path)
 await git(path,{message:'Remove receipt',sha},false,'DELETE')
 }catch(e){throw Error('照片未能從私人庫移除：'+(e.message||'連線失敗'))}
 })
 if(action==='get'){
 const blob=await git(path,null,true)
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.replace(/^data:[^;]+;/,'data:image/jpeg;'));reader.onerror=reject;reader.readAsDataURL(blob)})}
}

