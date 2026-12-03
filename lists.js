
export const paymentNames={efectivo:"Efectivo",transferencia:"Transferencia",tarjeta:"Tarjeta",otro:"Otro"};
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function matchesText(query,...values){return norm(query).split(/\s+/).every(q=>values.some(v=>norm(v).includes(q)));}
export function paginate(items,page=1,size=10){const pages=Math.max(1,Math.ceil(items.length/size)),current=Math.max(1,Math.min(pages,Math.trunc(page)||1)),start=(current-1)*size;return {items:items.slice(start,start+size),page:current,pages,total:items.length,start:items.length?start+1:0,end:Math.min(items.length,start+size)};}
export function paymentBreakdown(shift){const result={efectivo:0,transferencia:0,tarjeta:0,otro:0};for(const sale of Object.values(shift?.ventas||{})){const amount=Number(sale.totalCentavos??Math.round(Number(sale.precioTotal||0)*100));if(Number.isFinite(amount)&&Object.hasOwn(result,sale.medio))result[sale.medio]+=amount;}return result;}
export function commercialDay(v){if(!v)return "";const d=new Date(v);return Number.isNaN(d.valueOf())?"":new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Argentina/Cordoba",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);}
export function historyFilter(items,{query="",method="",from="",to=""}={},describe=()=>[]){return items.filter(x=>{const day=x.day||commercialDay(x.timestamp||x.at||x.fin);return (!method||x.medio===method)&&(!from||day>=from)&&(!to||day<=to)&&matchesText(query,...describe(x));});}
