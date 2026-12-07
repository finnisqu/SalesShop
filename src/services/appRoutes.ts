import type {NavigationLocation,AppView,CatalogSection} from '../store/navigationStore';

/** Pure route mapping. Customer signing (/q/) stays in the isolated public shell. */
const SECTIONS:readonly CatalogSection[]=['materials','sinks','other','rates','suppliers','tags'];
const clean=(id:string)=>{
  try {return decodeURIComponent(id);} catch {return '';}
};
const segment=(value:string)=>encodeURIComponent(value);
// Decode once, refuse invalid escape sequences and empty IDs. Encoded slashes
// are legitimate ID characters and must still round-trip.
const recordId=(segment:string)=>{
  if(!segment||segment.includes('/'))return null;
  const id=clean(segment);
  return id.trim()&&!/[\x00-\x1f\x7f]/.test(id)?id:null;
};

export function parseSalesShopRoute(pathname:string):Partial<NavigationLocation>|null{
  const path=pathname.replace(/\/+$/,'')||'/';
  if(path==='/')return null;
  if(path==='/home')return{view:'home'};
  if(path==='/quotes')return{view:'quotes',focusedQuoteId:null};
  if(path==='/tasks')return{view:'tasks'};
  if(path.startsWith('/quotes/')){
    const id=recordId(path.slice('/quotes/'.length));
    return id?{view:'quotes',focusedQuoteId:id}:null;
  }
  if(path==='/board')return{view:'dashboard'};
  if(path.startsWith('/board/projects/')){
    const id=recordId(path.slice('/board/projects/'.length));
    return id?{view:'dashboard',focusedProjectId:id}:null;
  }
  if(path.startsWith('/board/accounts/')){
    const id=recordId(path.slice('/board/accounts/'.length));
    return id?{view:'dashboard',focusedCompanyId:id}:null;
  }
  if(path==='/connections')return{view:'dashboard'};
  if(path.startsWith('/connections/companies/')){
    const id=recordId(path.slice('/connections/companies/'.length));
    return id?{view:'dashboard',focusedCompanyId:id}:null;
  }
  if(path.startsWith('/connections/deals/')){
    const id=recordId(path.slice('/connections/deals/'.length));
    return id?{view:'dashboard',focusedProjectId:id}:null;
  }
  if(path.startsWith('/connections/people/')){
    const id=recordId(path.slice('/connections/people/'.length));
    return id?{view:'dashboard',focusedContactId:id}:null;
  }
  if(path==='/notebook')return{view:'notebook'};
  if(path==='/tools')return{view:'tools'};
  if(path==='/cad-lite')return{view:'cad-lite'};
  if(path==='/catalog')return{view:'catalog'};
  if(path.startsWith('/catalog/')){
    const section=path.slice('/catalog/'.length);
    return SECTIONS.includes(section as CatalogSection)?{view:'catalog',catalogSection:section as CatalogSection}:null;
  }
  if(path==='/settings')return{view:'settings'};
  return null;
}

export function salesShopRoutePath(location:Pick<NavigationLocation,'view'|'catalogSection'|'focusedProjectId'|'focusedCompanyId'|'focusedContactId'|'focusedQuoteId'>):string{
  const view:AppView=location.view;
  switch(view){
    case 'home':return '/home';
    case 'tasks':return '/tasks';
    case 'quotes':return location.focusedQuoteId?'/quotes/'+segment(location.focusedQuoteId):'/quotes';
    case 'board':return location.focusedProjectId?'/board/projects/'+segment(location.focusedProjectId):
      location.focusedCompanyId?'/board/accounts/'+segment(location.focusedCompanyId):'/board';
    case 'dashboard':return location.focusedProjectId?'/connections/deals/'+segment(location.focusedProjectId):
      location.focusedContactId?'/connections/people/'+segment(location.focusedContactId):
      location.focusedCompanyId?'/connections/companies/'+segment(location.focusedCompanyId):'/connections';
    case 'notebook':return '/notebook';
    case 'tools':return '/tools';
    case 'cad-lite':return '/cad-lite';
    case 'catalog':return '/catalog/'+location.catalogSection;
    case 'settings':return '/settings';
  }
}
