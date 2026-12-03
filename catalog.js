
const collator=new Intl.Collator("es-AR",{sensitivity:"base",numeric:true});
export const normalizeSearch=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
export function productMatches(p,query){
 const q=normalizeSearch(query);if(!q)return true;
 const name=normalizeSearch(p.nombre),code=normalizeSearch(p.codigo);
 return q.split(" ").every(term=>name.includes(term)||code.includes(term));
}
const numeric=v=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
export function sortedProducts(products,field="name",direction="asc",categories={}){
 const dir=direction==="desc"?-1:1;
 const val=p=>{switch(field){
  case "price":return p.precioPendiente?null:numeric(p.precioTotal??Number(p.precioCosto||0)*(1+Number(p.porcentajeGanancia??30)/100));
  case "cost":return p.costoPendiente?null:numeric(p.precioCosto);
  case "stock":return numeric(p.cantidad);
  case "markup":return p.recargoPendiente?null:numeric(p.porcentajeGanancia);
  case "minimum":return numeric(p.stockMinimo??0);
  case "category":return categories[p.categoriaId]?.nombre??null;
  case "code":return p.codigo??null;
  case "date":return p.fechaIngreso||null;
  default:return p.nombre??null;
 }};
 return [...products].sort((a,b)=>{const x=val(a),y=val(b);if(x==null&&y!=null)return 1;if(y==null&&x!=null)return -1;const c=x==null?0:typeof x==="number"&&typeof y==="number"?x-y:collator.compare(String(x),String(y));return c*dir||collator.compare(a.nombre??"",b.nombre??"")||collator.compare(a.codigo??"",b.codigo??"")||String(a.id).localeCompare(String(b.id));});
}
export function saleMatches(products,query){
 const q=normalizeSearch(query);if(!q)return [];
 const rank=p=>normalizeSearch(p.codigo)===q?0:normalizeSearch(p.nombre)===q?1:normalizeSearch(p.nombre).startsWith(q)?2:3;
 return sortedProducts(products.filter(p=>!p.archivado&&!p.precioPendiente&&productMatches(p,q))).sort((a,b)=>rank(a)-rank(b));
}
