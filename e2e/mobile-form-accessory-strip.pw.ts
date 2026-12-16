import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';

const sharedCSS=readFileSync(new URL('../src/components/mobile-sheet.css',import.meta.url),'utf8');

test('native keyboard accessory strip gets paint without moving the form actions',async({page})=>{
 // Synthetic accessory strip: browser UI cannot be controlled by Playwright.
 await page.setContent(`<html data-sales-theme="dark" data-ss-mobile-keyboard="open">
 <head><meta name="viewport" content="width=device-width,initial-scale=1">
 <style>html{--ss-theme-card:#303d45}body{margin:0;background:#d04444}
 .ss-mobile-sheet-backdrop{--ss-mobile-visual-height:280px;--ss-mobile-visual-top:0px;
 position:fixed;top:0;left:0;width:100%;height:280px;overflow:hidden;display:flex}
 .ss-mobile-sheet{height:272px;width:100%;display:flex;flex-direction:column;background:var(--ss-theme-card)}
 textarea{flex:1}footer{height:52px;background:var(--ss-theme-card)}</style>
 </head><body><div class="ss-mobile-sheet-backdrop"><form class="ss-mobile-sheet">
 <textarea aria-label="Notes"></textarea><footer class="ss-mobile-sheet-actions"><button type="button">Save</button></footer>
 </form></div></body></html>`);
 await page.addStyleTag({content:sharedCSS});
 await page.getByRole('textbox',{name:'Notes'}).focus();
 const backdrop=page.locator('.ss-mobile-sheet-backdrop');
 const footer=page.locator('footer');
 const mobile=await page.evaluate(()=>matchMedia('(max-width:760px), (orientation:landscape) and (max-height:520px) and (pointer:coarse)').matches);
 const painted='rgb(48, 61, 69) 0px 96px 0px 0px';
 await expect(backdrop).toHaveCSS('box-shadow',mobile?painted:'none');
 const before=await footer.boundingBox();
 // Removing the keyboard flag removes the paint, not the footer's anchor.
 // Keyboard-specific padding can change its height; its bottom stays fixed.
 await page.evaluate(()=>delete document.documentElement.dataset.ssMobileKeyboard);
 await expect(backdrop).toHaveCSS('box-shadow','none');
 const after=await footer.boundingBox();
 expect(before).not.toBeNull();expect(after).not.toBeNull();
 expect(Math.abs(before!.y+before!.height-after!.y-after!.height)).toBeLessThan(1);
 await page.evaluate(()=>{document.documentElement.dataset.ssMobileKeyboard='open';
 document.documentElement.style.setProperty('--ss-theme-card','#fffaf0');});
 await expect(backdrop).toHaveCSS('box-shadow',mobile?'rgb(255, 250, 240) 0px 96px 0px 0px':'none');
 await page.getByRole('button',{name:'Save'}).click();
 await page.getByRole('textbox',{name:'Notes'}).blur();
 await page.evaluate(()=>{(document.activeElement as HTMLElement|null)?.blur();});
 await expect(backdrop).toHaveCSS('box-shadow','none');
});
