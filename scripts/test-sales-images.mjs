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
assert.match(result.src,/abc-v2-480-832-1080x1350\.webp$/);
assert.ok(result.after<result.before);
assert.deepEqual(await optimizeImage(store,key,png),result);
assert.equal(files.size,3);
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
assert.match(html,/sales-media\/abc-v2-480-832-1080x1350.webp/);
assert.equal(html.match(/fetchpriority="high"/g)?.length,1);
assert.equal(html.match(/loading="lazy"/g)?.length,1);
assert.equal(html.match(/width="1080" height="1350"/g)?.length,2);
assert.match(html,/bcl-payment-form/);
assert.match(html,/href="#tempah"/);
assert.doesNotMatch(productHTML(doc,{live:false}),/bc-encrypted-payment-embed/);
console.log('Sales image checks passed');
assert.match(html,/sizes="260px"/);
assert.match(html,/sizes="\(max-width: 780px\) 100vw, 780px"/);
assert.equal(html.match(/srcset=/g)?.length,2);
for (const w of [480,832]) {
 const name='media/abc-small2-'+w+'.webp';
 assert.ok(html.includes('/sales-'+name+' '+w+'w'));
 assert.equal((await sharp(files.get(name).bytes).metadata()).width,w);
}
const old='media/legacy-v1-1080x1350.webp';
const oldBytes=files.get(result.src.slice(1)).bytes;
const updated=await optimizeImage(store,old,oldBytes);
assert.deepEqual(files.get(updated.src.slice(1)).bytes,oldBytes);
const legacy=structuredClone(doc);
legacy.blocks.forEach(b=>{if(b.src)b.src='/'+old;});
const before=productHTML(legacy,{proxy:true,slug:'test'});
assert.doesNotMatch(before,/srcset=/);
assert.match(before,/width="1080" height="1350"/);
assert.deepEqual(before.match(/<script.*?<\/script>/gs),html.match(/<script.*?<\/script>/gs));
assert.doesNotMatch(productHTML(doc,{live:false}),/googletagmanager/);
const broken={put:async()=>{throw Error('Failed write');}};
await assert.rejects(optimizeImage(broken,key,png),/Failed write/);
console.log('Responsive variants, migration and tracking checks passed');
