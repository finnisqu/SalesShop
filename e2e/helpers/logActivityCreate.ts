import type {Locator,Page} from '@playwright/test';

export async function openInlineActivityCreator(page:Page,activity:Locator,kind:'Deal'|'Company'|'Person',name=''){
 const search=activity.getByRole('combobox',{name:'Search related records'});
 await search.click();
 await search.fill(name);
 await page.getByRole('listbox',{name:'Matching related records'}).getByRole('option',{name:/Create new/}).click();
 await page.getByRole('listbox',{name:'Choose a record type'}).getByRole('option',{name:kind,exact:true}).click();
 return activity.getByRole('group',{name:'Create new '+kind.toLowerCase()+' while logging'});
}
