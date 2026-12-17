const main=document.querySelector('main'), nav=document.querySelector('nav'), toast=document.querySelector('#toast')
let state, page='home', busy=false, timer, revision=0
let cart=JSON.parse(sessionStorage.cart||'[]'), sizes={}, draft={}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const button=(label,action,style='',disabled=false)=>`<button type="button" class="${style}" data-act="${action}" ${disabled?'disabled':''}>${label}</button>`
const money=n=>'₹'+n.toLocaleString('en-IN')
const count=id=>cart.reduce((sum,l)=>sum+(!id||l.item===id?l.qty:0),0)
function notice(message){
 clearTimeout(timer);toast.textContent=message;toast.hidden=false
 timer=setTimeout(()=>toast.hidden=true,3500)
}
async function request(action,data={}){
 const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Authorization:sessionStorage.token||''},body:JSON.stringify(data)})
 const result=await r.json()
 if(r.status===403){sessionStorage.clear();state=null;cart=[];draft={};go('home')}
 if(!r.ok)throw Error(result.error)
 return result
}
function go(next){page=next;render();window.scrollTo(0,0)}
async function refresh(){
 const stamp=++revision
 const fresh=await request('state')
 if(stamp!==revision||!sessionStorage.token)return
 if(JSON.stringify(fresh)===JSON.stringify(state))return
 if(page==='stock'&&document.activeElement.matches('input'))return
 const first=!state
 state=fresh
 if(first)go(state.role==='admin'?'orders':'menu')
 
 else if(page==='cart'&&document.activeElement.matches('input,textarea')){
   document.querySelector('#basket').innerHTML=basket()
   document.querySelector('#place').disabled=invalid()
   document.querySelector('#availability').innerHTML=availability()
 }else render()
}
function availability(){return state.opened?'<span class="pill">● Store online</span>':'<span class="pill red">● Store is closed</span>'}
function render(){
 if(!state){
 nav.innerHTML=button('Sign in','roles','dark')
 if(page==='home')main.innerHTML=`<section class="hero"><div class="art">${food('pizza')}</div><div><small>QUICKBITE KITCHEN</small><h1>Your cravings,<br><em>delivered.</em></h1><p>From cheesy pizza to wok-tossed noodles,<br>your favourites are just a few clicks away.</p></div>${button('Sign in &nbsp; →','roles','primary')}</section>`
 else main.innerHTML=`<section class="panel login"><small>QUICKBITE</small>${page==='roles'?'<h2>Sign in as</h2>'+button('User login &nbsp; →','user')+button('Admin login &nbsp; →','admin','dark'):`<h2>${page==='user'?'User':'Admin'} login</h2><form id="login"><label>${page==='user'?'User':'Admin'} ID<input name="uid" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button>Sign in →</button></form>`}${button('← Back',page==='roles'?'home':'roles','plain')}</section>`
 return
 }
 const admin=state.role==='admin'
 nav.innerHTML=(admin?button('Orders','orders',page==='orders'?'dark':'plain')+button('Manage items','stock',page==='stock'?'dark':'plain'):button('Menu','menu','plain')+button('My orders','history','plain')+button('Cart · '+count(),'cart'))+button('Log out','logout','plain')
 const titles={menu:'What are you craving?',history:'My orders',cart:'Your cart',orders:'Orders',stock:'Manage items'}
 main.innerHTML=`<div class="top"><div><small>${admin?'ADMIN DASHBOARD':'QUICKBITE KITCHEN'}</small><h2>${titles[page]}</h2></div><div id="availability">${availability()} ${admin?`<button class="switch" role="switch" aria-label="Store open" aria-checked="${state.opened}" data-act="toggle"><i></i></button>`:''}</div></div>`+
 (page==='menu'?menu():page==='cart'?checkout():page==='stock'?inventory():orders(admin))
}
function menu(){
 const descriptions={pizza:'Mozzarella, sweet corn, olives and a tangy tomato sauce.',noodles:'Wok-tossed vegetables, spring onions and chilli garlic.',rice:'Seasoned rice with colourful vegetables and herbs.',burger:'Crispy veggie patty with lettuce, tomato and cheese.'}
 return '<div class="grid">'+Object.entries(state.menu).map(([id,[name,options]])=>{
 const size=sizes[id]||Object.keys(options)[0],stock=state.stock[id]
 return `<article class="panel"><div class="dish ${id}">${food(id)}</div><h3>${name}</h3><p>${descriptions[id]}</p><div class="options">${Object.keys(options).map(s=>button(s,'size:'+id+':'+s,s===size?'dark':'plain')).join('')}</div><div class="row"><b>${money(options[size])}</b>${button(!stock?'Unavailable':!state.opened?'Closed':count(id)>=stock?'All in cart':'+ Add to cart','add:'+id+':'+size,'',!state.opened||count(id)>=stock)}</div></article>`
 }).join('')+'</div>'
}
function invalid(){return !state.opened||!cart.length||cart.some(l=>count(l.item)>state.stock[l.item])}
function basket(){
 let total=0
 return cart.map(({item,size,qty},i)=>{
 const [name,options]=state.menu[item],price=options[size]*qty
 total+=price
 return `<div class="line"><div>${food(item)}<strong>${name}<p>${size} · ${money(options[size])}</p></strong></div><div>${button('−','minus:'+i,'step')} ${qty} ${button('+','plus:'+i,'step',!state.opened||count(item)>=state.stock[item])} <b>${money(price)}</b></div></div>${count(item)>state.stock[item]?`<p class="red">Only ${state.stock[item]} available. Reduce the quantity.</p>`:''}`
 }).join('')+`<div class="row"><h3>Total</h3><b>${money(total)}</b></div>`
}
function checkout(){
 if(!cart.length)return '<div class="panel"><h3>Your cart is empty</h3>'+button('Browse menu','menu')+'</div>'
 return `<div class="split"><section><div class="panel" id="basket">${basket()}</div>${button('← Continue shopping','menu','plain')}</section><form class="panel" id="delivery"><h3>Delivery details</h3>
 <label>Full name<input required name="name" minlength="2" maxlength="60" value="${esc(draft.name||'')}"></label>
 <label>Mobile number<input required name="phone" inputmode="numeric" pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number" maxlength="10" value="${esc(draft.phone||'')}"></label>
 <label>Delivery address<textarea required name="address" minlength="10" maxlength="300" placeholder="House, street, locality, city and PIN">${esc(draft.address||'')}</textarea></label>
 <h3>Payment method</h3><label><input type="radio" name="payment" value="COD" checked> Cash on delivery</label><label class="muted"><input type="radio" disabled> Online payment · unavailable</label>
 <button id="place" ${invalid()?'disabled':''}>Place order →</button></form></div>`
}
function inventory(){
 return '<p>Available units across all sizes. Set to 0 to mark an item unavailable.</p>'+Object.entries(state.stock).map(([id,n])=>`<form class="panel line" data-item="${id}" data-old="${n}"><div>${food(id)}<strong>${state.menu[id][0]}<p>${n?n+' in stock':'Unavailable'}</p></strong></div><div><input type="number" aria-label="${id} stock" name="count" min="0" max="9999" required value="${n}"><button>Save</button></div></form>`).join('')
}
function orders(admin){
 return state.orders.map(o=>`<article class="panel order"><div class="row"><strong>Order #${o.id}</strong><span class="pill ${o.status}">${o.status}</span></div><p>${new Date(o.created*1000).toLocaleString('en-IN')}</p>
 ${o.lines.map(l=>`<div class="row"><span>${l.qty} × ${state.menu[l.item][0]} · ${l.size}</span>${money(l.qty*l.price)}</div>`).join('')}
 <hr><div class="row">Cash on delivery <b>${money(o.total)}</b></div><p>${esc(o.name)} · ${esc(o.phone)}<br>${esc(o.address)}</p>
 ${admin&&o.status==='Pending'?button('Accept','Accepted:'+o.id)+button('Decline','Declined:'+o.id,'plain'):''}</article>`).join('')||'<div class="panel">No orders yet.</div>'
}
async function run(fn){
 if(busy)return
 busy=true;revision++
 try{await fn()}catch(e){notice(e.message);if(page==='stock'){document.activeElement.blur();render()}}finally{busy=false}
}
function save(){sessionStorage.cart=JSON.stringify(cart);render()}
document.addEventListener('click',e=>{
 const action=e.target.closest('[data-act]')?.dataset.act
 if(!action)return
 run(async()=>{
 const [a,id,size]=action.split(':')
 if(a==='logout'){
 await request('logout');sessionStorage.clear();cart=[];state=null;draft={};go('home')
 }else if(a==='size'){sizes[id]=size;render()}
 else if(a==='add'){
 const line=cart.find(l=>l.item===id&&l.size===size)
 if(line)line.qty++;else cart.push({item:id,size,qty:1})
 save();notice('Added to cart')
 }else if(a==='minus'||a==='plus'){
 cart[id].qty+=a==='minus'?-1:1
 cart=cart.filter(l=>l.qty>0);save()
 }else if(a==='toggle'){await request('store',{opened:!state.opened});await refresh()}
 else if(['Accepted','Declined'].includes(a)){await request('decision',{id:+id,status:a});await refresh()}
 else go(a)
 })
})
document.addEventListener('input',e=>{if(e.target.form?.id==='delivery')draft=Object.fromEntries(new FormData(e.target.form))})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target, data=Object.fromEntries(new FormData(form))
 run(async()=>{
 if(form.id==='login')sessionStorage.token=(await request('login',{...data,role:page})).token
 else if(form.id==='delivery'){
 await request('order',{...data,lines:cart})
 cart=[];draft={};save();go('history');notice('Order placed')
 }else{
 await request('stock',{item:form.dataset.item,count:+data.count,previous:+form.dataset.old})
 document.activeElement.blur();notice('Stock saved')
 }
 await refresh()
 })
})
if(location.protocol!=='file:'){
 render()
 const poll=()=>{if(sessionStorage.token&&!busy)refresh().catch(e=>notice(e.message))}
 poll();setInterval(poll,2000)
}

