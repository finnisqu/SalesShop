import baseline from './playwright.config';
export default {
  ...baseline,workers:2,reporter:'list',
  use:{...baseline.use,baseURL:'http://127.0.0.1:5198',launchOptions:{executablePath:process.env.SALES_SHOP_CHROME_PATH},trace:'off',screenshot:'off'},
  webServer:{...(baseline.webServer as object),command:'npm run dev -- --host 127.0.0.1 --port 5198 --strictPort --no-open',url:'http://127.0.0.1:5198',reuseExistingServer:false},
};
