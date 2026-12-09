import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {defineConfig} from 'vitest/config';

const checkout=process.env.CAD_LITE_REVIEW_CHECKOUT;
if(!checkout) throw new Error('Set CAD_LITE_REVIEW_CHECKOUT to the CAD stable source ID review checkout.');
const cadSrc=resolve(checkout,'src');
if(!existsSync(resolve(cadSrc,'browser/sales-shop-revision-measurements.ts'))) {
  throw new Error('The CAD checkout does not contain the saved drawing measurement candidate.');
}

export default defineConfig({
  resolve:{alias:{'@cad-review':cadSrc}},
  test:{include:['scripts/qc/cad-revision-paired.fixture.ts'],environment:'node'},
});
