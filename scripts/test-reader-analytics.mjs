import assert from 'node:assert/strict';
import {retention,time,coverage,DAY,directory,savedPlaces} from '../assets/analytics-model.js';
const end=Date.UTC(2026,10,20);
const base={uid:'a',mode:'text',book:'book',chapter:2,at:end-8*DAY,ms:30000,from:10,to:20,total:20,next:true};
const audio={...base,mode:'audio',from:0,to:30000,total:60000};
assert.deepEqual(time([base,base,{...audio,at:base.at+10000}]),{active:1,total:40000,text:10000,audio:30000,returning:0});
assert.equal(time([base,{...base,at:end}]).returning,1);
assert.equal(time([{...base,ms:29000}]).active,0);
assert.deepEqual(coverage([audio,audio,{...audio,from:40000,to:60000}],'audio'),
  {covered:50000,possible:60000,repeat:30000,gaps:10000});
const events=[base,{...base,uid:'b',to:10},{...base,uid:'c',at:end},{...base,uid:'d',next:false}];
const later=[{...base,at:end-DAY},{...base,uid:'b',at:end}];
assert.deepEqual(retention(events,later,{},end),{started:4,eligible:2,continued:1,waiting:2,ended:3,finished:0,stalled:['b']});
assert.equal(retention(events,later,null,end).eligible,0);
assert.equal(retention([{...base,next:false}],later,{released:end-3*DAY},end).waiting,1);
const users=directory({admin:{ownerUid:'owner'},hidden:{handle:'p'},p:{ownerUid:'hidden',handle:'p'},'p~2':{ownerUid:'other',handle:'p'}},'owner');
assert.deepEqual([...users.values()].map(x=>x.name),['p','p~2']);
assert.deepEqual(savedPlaces({book:{reading:{2:{updatedAt:3}},bookmarks:{2:{updatedAt:1}},chapters:{2:{updatedAt:2}}}},[base]).map(x=>x.type),['Text','Saved place','Bookmark']);
console.log('Time overlap, playback ranges, release windows, identities and saved place tests passed.');
import {archive} from '../assets/reader-archive.js';
const changes=[];
await archive(end,async()=>({old:{...base,at:end-95*DAY},recent:base}),patch=>changes.push(patch));
assert.equal(changes.length,1);
assert.equal(changes[0]['readerActivity/old'],null);
assert(!('readerActivity/recent' in changes[0]));
assert.equal(Object.values(changes[0]).find(x=>x)?.text,30000);
console.log('Archive boundary passed.');

import {activityWindow,day} from '../assets/analytics-model.js';
const sample=[5,25,45,75,105,130].map(n=>({...base,at:end-n*DAY}));
const older=day(sample.at(-1).at);
const archiveData={[older]:{book:{text:1000,audio:2000,active:4},other:{text:20,audio:10,active:2}}};
for(const [days,count] of [[7,1],[30,2],[60,3],[90,4]]){
  const window=activityWindow(sample,sample,archiveData,'book',days,end);
  assert.equal(window.rows.length,count);
  assert.equal(window.feedback.length,count);
  assert.deepEqual(window.history,[]);
  assert.equal(window.text+window.audio,0);
}
const lifetime=activityWindow(sample,sample,archiveData,'book','all',end);
assert.equal(lifetime.rows.length,5);
assert.equal(lifetime.feedback.length,6);
assert.equal(lifetime.history.length,1);
assert.equal(lifetime.audio,2000);
assert.equal(lifetime.text,1000);
assert.equal(time(lifetime.rows).active,1);
assert.equal(activityWindow([],[],archiveData,'','all',end).audio,2010);
assert.equal(activityWindow(sample,[],{},'book','all',end).rows.length,6);
console.log('Activity windows, all-time notes, book filtering and archive overlap passed.');
