// Run with node --import tsx scripts/test-sales-images.mjs (tsx as a development tool).
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { optimizeImage } from '../lib/optimize-image.ts';
import { productHTML } from '../lib/product-render.ts';
import { bookSettings, validateDocument } from '../lib/page-model.ts';

const files = new Map();
const store = {
  async put(key, bytes, options) {
    assert.equal(options.onlyIf.etagDoesNotMatch, '*');
    if (files.has(key)) return null;
    files.set(key, { size: bytes.length, customMetadata: options.customMetadata,
      body: new ReadableStream(), bytes });
    return {etag:'test'};
  },
  async get(key) {return files.get(key);}
};
const png = await sharp({create:{width:1440,height:1800,channels:3,background:'white'}}).png().toBuffer();
const key='media/abc.png';
const result=await optimizeImage(store,key,png);
assert.match(result.src,/abc-v1-1080x1350\.webp$/);
assert.ok(result.after<result.before);
assert.deepEqual(await optimizeImage(store,key,png),result);
assert.equal(files.size,1);
assert.ok(!files.has(key));
const small=await sharp(png).resize(60).jpeg().toBuffer();
assert.match((await optimizeImage(store,'media/x.jpg',small)).src,/-60x75\./);
await assert.rejects(optimizeImage(store,key,Buffer.from('invalid')));
const blocks=['text','text','image','offer','checkout'].map((type,i)=>({
  type,id:String(i),title:'Poster',body:'',src:type==='image'||type==='offer'?result.src:''
}));
const doc=validateDocument({settings:bookSettings,blocks});
assert.ok(doc);
const html=productHTML(doc,{proxy:true,slug:'test'});
assert.match(html,/sales-media\/abc-v1-1080x1350.webp/);
assert.equal(html.match(/fetchpriority="high"/g)?.length,1);
assert.equal(html.match(/loading="lazy"/g)?.length,1);
assert.equal(html.match(/width="1080" height="1350"/g)?.length,2);
assert.match(html,/bcl-payment-form/);
assert.match(html,/href="#tempah"/);
assert.doesNotMatch(productHTML(doc,{live:false}),/bc-encrypted-payment-embed/);
console.log('Sales image checks passed');
