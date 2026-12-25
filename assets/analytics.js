import {openAccount} from './reader-account.js?v=5';
import {DAY,day,unique,group,time,coverage,retention,directory,savedPlaces,reached,activityWindow} from './analytics-model.js?v=2';

const el=id=>document.getElementById(id);
const gate=el('reportsGate'),login=el('accessLogin'),message=el('accessMessage'),panel=el('reports');
const names=new Map();
const catalog=Array.from(el('reportCatalog').content.querySelectorAll('a'),link=>{
  const {book,chapter,name,released}=link.dataset;
  names.set(book,name===book?book.replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase()):name);
  return {book,chapter:Number(chapter),title:link.textContent,url:link.href,released:Date.parse(released)||0};
}).sort((a,b)=>a.book.localeCompare(b.book)||a.chapter-b.chapter);
const id=c=>c.book+'/'+c.chapter;
const catalogIndex=new Map(catalog.map(c=>[id(c),c]));
const label=c=>names.get(c.book)+' · '+c.title;
const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const when=t=>t&&Number.isFinite(+t)?date.format(t):'Time unknown';
const pct=(n,d)=>d?Math.round(100*n/d)+'%':'—';
function duration(ms){
  const s=Math.round(ms/1000);
  return s>=3600?Math.floor(s/3600)+'h '+Math.floor(s/60%60)+'m':s>=60?Math.floor(s/60)+'m '+s%60+'s':s+'s';
}
function node(tag,cls,...kids){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  n.append(...kids);
  return n;
}
const small=text=>node('small','',text);
const title=text=>node('h2','',text);
const card=(...items)=>node('section','report-card',...items);
const grid=(...items)=>node('div','report-grid',...items);
const metric=(name,value,detail)=>card(small(name),node('strong','stat',value),small(detail));
function button(text,click,cls=''){
  const b=node('button',cls,text);b.type='button';b.onclick=click;return b;
}
function select(name,choices,value,change){
  const s=node('select');
  for(const [key,text] of choices)s.add(new Option(text,key,false,String(value)===String(key)));
  s.onchange=()=>change(s.value);
  return node('label','',small(name),s);
}
// Expanded rows survive live redraws of the same view.
let view='',tableCount=0;
const expanded=new Map();
function table(headers,rows,empty='No records for these filters.'){
  const key=view+'/'+tableCount++;
  if(!rows.length)return node('p','empty',empty);
  const t=node('table','',node('thead','',node('tr','',...headers.map(h=>node('th','',h)))));
  const body=node('tbody');
  let shown=0;
  const more=button('Show more',()=>{add(shown+40);expanded.set(key,shown)});
  function add(limit){
    for(const values of rows.slice(shown,limit)){
      body.append(node('tr','',...values.map(v=>node('td','',v))));
    }
    shown=limit;more.hidden=shown>=rows.length;
  }
  add(expanded.get(key)||40);t.append(body);
  const region=node('div','report-table',t);
  region.tabIndex=0;
  return node('div','',region,more);
}
function review(c,index,version,excerpt,notes=false){
  const a=node('a','',index==null?'Open notes':'Passage '+(index+1));
  const params=new URLSearchParams({review:index??-1,v:version||''});
  if(notes)params.set('notes','1');
  const update=()=>a.href=c.url+'#'+params;
  a.target='_blank';a.rel='noopener noreferrer';
  if(excerpt){
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(excerpt)).then(hash=>{
      params.set('line',Array.from(new Uint8Array(hash).slice(0,8),x=>x.toString(16).padStart(2,'0')).join(''));
      update();
    });
  }else update();
  return a;
}

let serial=0,shownUser=null,stopLive=()=>{};
function clear(){
  serial++;
  shownUser=null;
  stopLive();stopLive=()=>{};
  panel.replaceChildren();panel.hidden=true;gate.hidden=false;
  login.hidden=true;login.onclick=null;
}
openAccount().then(api=>{
  const {auth,authSDK}=api;
  api.onAccess(({user,admin,checking,features})=>{
    // Hourly token refreshes recheck access. Keep the open report meanwhile.
    if(user && user===shownUser && (checking || admin))return;
    clear();
    if(checking){message.textContent='Checking access…';return}
    if(!admin){
      message.textContent=!user?'Sign in with an authorized account.':!features?'Access unavailable. Check connectivity and the published database rules.':'This account does not have access.';
      login.hidden=false;
      login.textContent=user?'Sign out':'Sign in with Google';
      login.onclick=async()=>{
        try{
          if(user)await authSDK.signOut(auth);
          else await authSDK.signInWithPopup(auth,new authSDK.GoogleAuthProvider());
        }catch{message.textContent='Could not finish sign-in. Please try again.'}
      };
      return;
    }
    gate.hidden=true;panel.hidden=false;
    shownUser=user;
    dashboard(api,user,serial);
  });
}).catch(()=>{clear();message.textContent='Could not verify access. Reload to try again.'});

function dashboard({auth,authSDK,db},user,session){
  const current=()=>serial===session&&auth.currentUser===user;
  const root=db.ref(db.getDatabase(auth.app));
  let book=names.has('atherien')?'atherien':'',days=30,tab='Overview',person='',chapter='',version='';
  let users,events,notes,archive,loaded,changed=0;
  const status=node('p','report-status','Loading saved places and activity…');
  status.role='status';
  const filters=node('div','filters'),nav=node('nav','report-tabs'),body=node('div','report-body');
  nav.setAttribute('aria-label','Analytics sections');
  const retry=button('Try again',start);
  retry.hidden=true;
  const heading=node('div','report-head',node('div','',node('span','admin-label','STELLAR VAIL   /   ADMIN'),node('h1','','Reader analytics')),
    node('div','actions',retry,button('Sign out',()=>authSDK.signOut(auth))));
  panel.replaceChildren(heading,filters,nav,status,body);
  // Every source stays subscribed. Firebase sends only what changed, and
  // several changes close together become one redraw.
  const live=new Map(),stops=new Map();
  const activityRef=db.child(root,'readerActivity');
  const recent=()=>db.query(activityRef,db.orderByChild('at'),db.startAt(Date.now()-90*DAY));
  let timer,connected=false,failed=false;
  function watch(name,source){
    stops.get(name)?.();
    live.delete(name);
    stops.set(name,db.onValue(source,snapshot=>{
      if(!current())return;
      live.set(name,snapshot.val());
      changed=Date.now();
      schedule();
    },error=>{if(current())fail(error)}));
  }
  function start(){
    stop();
    failed=false;retry.hidden=true;
    stops.set('connection',db.onValue(db.child(root,'.info/connected'),snapshot=>{
      connected=snapshot.val()===true;
      if(current())showStatus();
    }));
    watch('readerProgress',db.child(root,'readerProgress'));
    watch('readerTestAccounts',db.child(root,'readerTestAccounts'));
    for(const c of catalog)watch('notes/'+id(c),db.child(root,'bookReaderNotes/'+id(c)));
    watchActivity();
  }
  function watchActivity(){
    const lifetime=days==='all';
    watch('readerActivity',lifetime?activityRef:recent());
    if(lifetime)watch('readerDaily',db.child(root,'readerDaily'));
    showStatus();
  }
  function stop(){
    clearTimeout(timer);timer=null;
    for(const end of stops.values())end();
    stops.clear();live.clear();
  }
  function fail(error){
    stop();
    failed=true;loaded=0;
    body.replaceChildren();nav.replaceChildren();filters.replaceChildren();
    retry.hidden=false;
    showStatus();
    console.warn('Live report stopped',error.code||error.name);
  }
  const ready=()=>[...stops.keys()].every(name=>name==='connection'||live.has(name));
  function showStatus(){
    status.classList.toggle('is-live',connected&&!failed&&ready());
    status.textContent=failed?'Reports unavailable. Check your connection and Firebase rules, then try again.':
      !ready()?'Loading saved places and activity…':
      (connected?'Live':'Reconnecting…')+' · Last change received '+when(changed)+' CT · Admin excluded · Saved places show the latest state across all dates.';
  }
  function schedule(wait=400){
    // A hidden tab catches up when it is opened again.
    if(timer||failed||document.hidden)return;
    timer=setTimeout(()=>{
      timer=null;
      if(!current()||!ready())return;
      // Do not pull text out from under someone who is selecting it.
      const picked=getSelection();
      if(loaded&&picked&&!picked.isCollapsed&&body.contains(picked.anchorNode))return schedule(2000);
      collect();
      redraw();
    },wait);
  }
  const resume=()=>{if(!document.hidden)schedule(0)};
  document.addEventListener('visibilitychange',resume);
  const minute=setInterval(schedule,60000,0); // Date windows move with the clock.
  stopLive=()=>{stop();clearInterval(minute);document.removeEventListener('visibilitychange',resume)};
  function collect(){
    const testing=live.get('readerTestAccounts');
    const excluded=uid=>uid===user.uid || testing?.[uid]===true;
    users=directory(live.get('readerProgress'),user.uid);
    for(const uid of users.keys())if(excluded(uid))users.delete(uid);
    events=Object.values(live.get('readerActivity')||{}).filter(e=>!excluded(e.uid)&&catalogIndex.has(id(e))).sort((a,b)=>a.at-b.at);
    archive=live.get('readerDaily')||{};
    notes=catalog.flatMap(c=>Object.values(live.get('notes/'+id(c))||{})
      .filter(n=>n?.uid&&!excluded(n.uid)).map(n=>({...n,...c,at:n.created}))).sort((a,b)=>b.at-a.at);
    for(const {uid} of [...events,...notes])if(!users.has(uid))users.set(uid,{uid,name:'Reader · '+uid.slice(-6)});
    loaded=Date.now();
  }
  // Redraw in place: keep the page and table scroll, focus and open menus.
  function redraw(){
    const scrolls=()=>[...body.querySelectorAll('.report-table,.chapter-chart')];
    const targets=()=>[...panel.querySelectorAll('button,select,a,.report-table')];
    const positions=scrolls().map(x=>x.scrollLeft),y=scrollY;
    const active=document.activeElement,index=targets().indexOf(active);
    render(active?.tagName==='SELECT'&&filters.contains(active));
    scrolls().forEach((x,i)=>{x.scrollLeft=positions[i]||0});
    if(index>=0&&!active.isConnected)targets()[index]?.focus({preventScroll:true});
    scrollTo({top:y,behavior:'instant'});
  }
  function render(keepFilters=false){
    if(!current()||!loaded)return;
    view=[tab,book,days,person,chapter,version].join('|');tableCount=0;
    const cs=catalog.filter(c=>!book||c.book===book);
    const windowData=activityWindow(events,notes,archive,book,days,loaded);
    const {rows:all,feedback,history}=windowData;
    const starts=all.filter(e=>e.ms);
    const byChapter=group(all,id),byReader=group(all,'uid'),byNote=group(feedback,'uid');
    const rows=cs.map((c,i)=>{
      const next=cs[i+1]?.book===c.book?cs[i+1]:null;
      const data=byChapter.get(id(c))||[];
      return {c,next,data,...retention(data,next?byChapter.get(id(next))||[]:[],next,loaded)};
    });
    const people=Array.from(users.values()).map(u=>{
      const places=savedPlaces(u.entry,cs);
      const activity=byReader.get(u.uid)||[],comments=byNote.get(u.uid)||[];
      return {...u,places,activity,comments,last:Math.max(places[0]?.updatedAt||0,activity.at(-1)?.at||0,comments[0]?.at||0)};
    }).filter(u=>u.places.length||u.activity.length||u.comments.length).sort((a,b)=>b.last-a.last);
    function go(name,uid='',ch=''){
      tab=name;person=uid;chapter=ch;version='';render();
    }
    const who=uid=>button(users.get(uid)?.name||'Reader',()=>go('Readers',uid),'report-link');
    const change=()=>go(tab);
    if(!keepFilters)filters.replaceChildren(select('Book',[['','All books'],...names],book,v=>{book=v;change()}),
      select('Activity window',[...[7,30,60,90].map(d=>[d,'Last '+d+' days']),['all','All time']],days,v=>{
        days=v==='all'?v:Number(v);
        version='';
        if(days==='all'&&!stops.has('readerDaily')){
          loaded=0;
          body.replaceChildren();
          watchActivity();
        }else render();
      }));
    nav.replaceChildren(...['Overview','Chapters','Readers','Audiobook','Feedback'].map(name=>{
      const b=button(name,()=>go(name));b.setAttribute('aria-pressed',name===tab);return b;
    }));
    showStatus();
    body.replaceChildren();
    if(history.length){
      const detail=all.length?'Detailed activity starts '+when(all[0].at)+' CT.':'Only archived totals remain for this selection.';
      body.append(small('All-time reading and listening include archived days. '+detail+' Archived days have no individual reader, session or chapter breakdown.'));
    }
    if(!all.length&&!history.length&&!feedback.length)body.append(node('p','empty','No tracked activity in this period. Historical saved places appear under Readers. Time and completion start with new activity.'));
    const totals=time(starts);
    const reading=totals.text+windowData.text,listening=totals.audio+windowData.audio;
    if(tab==='Overview'){
      const final=rows.filter(x=>!x.next),lastIds=new Set(final.map(x=>id(x.c)));
      const caught=unique(all.filter(e=>lastIds.has(id(e))&&(reached(e)||e.mode==='finished')));
      body.append(grid(metric('Active readers',totals.active,totals.returning+' returned on another day'),
        metric('Caught up',caught,book?'Reached the latest ending':'At least one book'),
        metric('Listening time',duration(listening), 'Distinct listeners · '+unique(starts.filter(e=>e.mode==='audio'))),
        metric('Notes added',feedback.length,'Distinct commenters · '+unique(feedback))));
      const focus=rows.filter(x=>x.eligible&&x.stalled.length).sort((a,b)=>b.stalled.length-a.stalled.length)[0];
      const chart=node('div',book?'chapter-chart':'chapter-chart by-book');
      const max=Math.max(1,...rows.map(r=>r.started));
      const bars=book?rows.map(r=>[r.c.chapter,r.started,id(r.c),r.c.title]):
        Array.from(names,([key,name])=>[name,unique(starts.filter(e=>e.book===key)),key,name]);
      const barMax=book?max:Math.max(1,...bars.map(r=>r[1]));
      for(const [key,num,target,caption] of bars){
        const b=button('',()=>{if(book)go('Chapters','',target);else{book=target;change()}},focus&&target===id(focus.c)?'focus-bar':'');
        b.title=caption+' · '+num+' readers';b.setAttribute('aria-label',b.title);
        const bar=node('span','bar');
        bar.style.height=(num/barMax*130)+'px';
        b.append(node('strong','',num),bar,small(key));chart.append(b);
      }
      const insight=card(title('Where to look first'));
      if(focus)insight.append(small(label(focus.c)+' → '+focus.next.title),node('strong','stat',focus.continued+' of '+focus.eligible+' continued'),
        node('p','',focus.stalled.length+' had no next start within seven days. Check their last passages and feedback before drawing conclusions.'),
        button('Review this chapter',()=>go('Chapters','',id(focus.c))));
      else insight.append(node('p','','No measured continuation gap yet. Chapters need a full week with the next release available.'),button('View chapter details',()=>go('Chapters')));
      body.append(node('div','report-split',card(title(book?'How far did readers get?':'Readers by book'),small('Distinct accounts with recorded reading or playback. Select a bar to explore.'),chart),insight));
      body.append(grid(metric('Readers on file',people.length,'Includes older saved positions'),
        metric('Reading time',duration(reading),'Estimated focused time'),
        metric('Sessions',unique(starts,'session'),'Visits with measured activity'),
        metric('Marked finished',unique(all.filter(e=>e.mode==='finished')),'Readers confirming a finish')));
      const daily=Array.from(group(starts,e=>day(e.at)),([date,data])=>{
        const t=time(data);return [date,unique(data),t.active,duration(t.text),duration(t.audio)];
      }).reverse();
      body.append(card(title('Daily activity'),table(['Chicago date','Readers','Active ≥30s','Reading','Listening'],daily)));
      if(history.length)body.append(card(title('Archived daily totals'),small('Included in reading and listening time. Active accounts are counted per book, per day.'),
        table(['Date','Book','Active','Reading','Listening'],history.map(h=>[h.date,names.get(h.book)||h.book,h.active,duration(h.text),duration(h.audio)]))));
    }
    if(tab==='Chapters'){
      body.append(card(title('Chapter continuation'),small('Each start counts once per reader in this window. Only starts with seven days to continue enter the rate. A final passage or audio ending is separate from a confirmed finish.'),
        table(['Chapter','Started','At end','Confirmed','Next in 7 days','Pending','Avg. time'],rows.map(r=>[
          button(book?r.c.title:label(r.c),()=>go('Chapters','',id(r.c)),'report-link'),r.started,r.ended+' · '+pct(r.ended,r.started),r.finished,
          r.next?(r.eligible?r.continued+'/'+r.eligible+' · '+pct(r.continued,r.eligible):'Pending'):'Latest',r.next?r.waiting:'—',r.started?duration(time(r.data).total/r.started):'—']))));
      const r=rows.find(x=>id(x.c)===chapter)||rows[0];
      if(r){
        const measures=coverage(r.data,'text');
        body.append(grid(metric('Text seen',pct(measures.covered,measures.possible),'Visible passages per reader and revision'),
          metric('Bookmarks',r.data.filter(e=>e.mode==='bookmark').length,'Lines saved in this window'),
          metric('At the end',r.ended,'Reached text or audio ending'),
          metric('Confirmed',r.finished,'Selected Mark finished')));
        const views=group(r.data.filter(e=>e.mode==='text'),'revision');
        const heat=[];
        for(const [rev,list] of views){
          const bins=new Map();
          for(const e of list){
            for(let i=Math.floor((e.from-1)/10);i<=Math.floor((e.to-1)/10);i++){
              if(!bins.has(i))bins.set(i,new Map());
              const readers=bins.get(i);
              if(!readers.has(e.uid))readers.set(e.uid,new Set());
              readers.get(e.uid).add(e.session);
            }
          }
          const stops=Array.from(group(list,'uid').values(),items=>Math.floor((items.at(-1).to-1)/10));
          for(const [i,readers] of bins)heat.push([review(r.c,10*i,rev),readers.size,stops.filter(x=>x===i).length,Array.from(readers.values()).filter(s=>s.size>1).length,rev.slice(0,8)]);
        }
        const visits=people.filter(p=>p.places.some(x=>id(x.c)===id(r.c))||p.activity.some(e=>id(e)===id(r.c)));
        body.append(card(title(label(r.c)),button('Review feedback',()=>go('Feedback','',id(r.c))),
          table(['Reader','Last recorded place','Time','Next chapter'],visits.map(p=>{
            const last=p.places.find(x=>id(x.c)===id(r.c));
            return [who(p.uid),last?review(r.c,last.index,null,last.excerpt):'—',duration(time(p.activity.filter(e=>id(e)===id(r.c))).total),r.stalled.includes(p.uid)?'No start in 7 days':'—'];
          })),title('Last visible text by passage group'),small('Groups of ten passages, ranked by how many readers last viewed text there. Revisited counts readers who saw the group in more than one session.'),
          table(['Starting at','Readers','Last view','Revisited','Revision'],heat.sort((a,b)=>b[2]-a[2]))));
      }
    }
    if(tab==='Readers'){
      const u=people.find(x=>x.uid===person);
      if(!u){
        body.append(card(title('Reader directory'),table(['Reader','Latest record','Saved place','Time','Sessions','Notes'],people.map(p=>[
          who(p.uid),when(p.last),p.places.length?label(p.places[0].c):'—',duration(time(p.activity).total),unique(p.activity.filter(e=>e.ms),'session'),p.comments.length]))));
      }else{
        const t=time(u.activity);
        const last=u.places[0];
        body.append(button('← All readers',()=>go('Readers'),'report-link'),title(u.name),grid(
          metric('Latest saved place',last?'Ch. '+last.c.chapter:'—',last?names.get(last.c.book):'None yet'),
          metric('Active time',duration(t.total),duration(t.text)+' text · '+duration(t.audio)+' audio'),
          metric('Sessions',unique(u.activity.filter(e=>e.ms),'session'),when(u.last)),metric('Notes',u.comments.length,'Current notes in this window')));
        body.append(card(title('Saved places'),small('Open a passage in review mode without moving your own bookmark. Older combined saves are labeled “Saved place.”'),
          table(['Chapter','Type','Passage','Audio offset','Saved'],u.places.map(p=>[label(p.c),p.type,
            node('div','',review(p.c,p.index,null,p.excerpt),small((p.excerpt||'').slice(0,140))),p.seconds==null?'—':duration(p.seconds*1000),when(p.updatedAt)]))));
        const sessions=Array.from(group(u.activity.filter(e=>e.ms||e.mode==='finished'),'session').values()).reverse().map(items=>{
          const e=items.at(-1),t=time(items);
          const text=items.filter(x=>x.mode==='text');
          return [when(e.at),label(catalogIndex.get(id(e))),duration(t.text),duration(t.audio),
            text.length?pct(Math.max(...text.map(x=>x.to)),text[0].total):'—',items.some(x=>x.mode==='finished')?'Confirmed':items.some(reached)?'Reached end':'—'];
        });
        body.append(card(title('Visit history'),table(['Last activity','Chapter','Text','Audio','Furthest text','End'],sessions)),feedbackList(u.comments));
      }
    }
    if(tab==='Audiobook'){
      const audio=starts.filter(e=>e.mode==='audio'),cov=coverage(audio,'audio');
      body.append(grid(metric('Listeners',unique(audio),'Distinct accounts'),metric('Listening',duration(listening),'Elapsed playback'),
        metric('Replayed',duration(cov.repeat),'Recording time heard again'),metric('Unheard gaps',duration(cov.gaps),'Before furthest playback')),
        card(title('Listening by chapter'),small('Coverage counts unique recorded ranges per reader and revision. Unheard ranges can include earlier listening outside the filter.'),
          table(['Chapter','Listeners','Listening','Coverage','End','Replayed','Gaps'],rows.map(r=>{
            const a=r.data.filter(e=>e.mode==='audio'),cov=coverage(a,'audio');
            return [book?r.c.title:label(r.c),unique(a),duration(time(a).audio),pct(cov.covered,cov.possible),unique(a.filter(reached)),duration(cov.repeat),duration(cov.gaps)];
          }))));
      const ranges=[];
      for(const part of group(audio,e=>[e.uid,id(e),e.revision].join('/')).values()){
        let end=0;
        for(const e of part.sort((a,b)=>a.from-b.from)){
          if(e.from>end+1000)ranges.push([who(e.uid),label(catalogIndex.get(id(e))),duration(end)+' – '+duration(e.from),e.revision.slice(0,8)]);
          end=Math.max(end,e.to);
        }
      }
      body.append(card(title('Unheard sections'),table(['Listener','Chapter','Recording range','Revision'],ranges)));
    }
    if(tab==='Feedback'){
      const scope=e=>!chapter||id(e)===chapter;
      const rev=e=>e.revision||'Older notes';
      const versions=new Set([...all,...feedback].filter(scope).map(rev));
      if(!keepFilters)filters.append(select('Chapter',[['','All chapters'],...cs.map(c=>[id(c),book?c.title:label(c)])],chapter,v=>go('Feedback','',v)),
        select('Revision',[['','All revisions'],...Array.from(versions,v=>[v,v])],version,v=>{version=v;render()}));
      const matches=e=>scope(e)&&(!version||rev(e)===version);
      const filtered=feedback.filter(matches);
      const revisions=Array.from(group([...feedback,...all].filter(matches),e=>id(e)+'/'+rev(e)).values(),list=>{
        const first=list[0],activity=list.filter(e=>e.ms),comments=list.filter(e=>e.created);
        return [label(catalogIndex.get(id(first))),rev(first),unique(activity),unique(activity.filter(reached)),comments.length,unique(comments)];
      });
      body.append(card(title('Manuscript revisions'),small('Each manuscript text has a content ID. Notes saved before tracking remain unassigned.'),
        table(['Chapter','Revision','Readers','At end','Notes','Commenters'],revisions)));
      const groups=Array.from(group(filtered,e=>JSON.stringify([id(e),rev(e),e.passage??null,e.excerpt])).values()).sort((a,b)=>b.length-a.length);
      body.append(card(title('Most discussed passages'),table(['Chapter','Passage','Notes','Readers'],groups.map(list=>[label(list[0]),list[0].excerpt||'Chapter note',list.length,unique(list)]))),feedbackList(filtered));
    }
    function feedbackList(list){
      return card(title('Reader feedback'),table(['Reader','Chapter','Comment','Created'],list.map(n=>[who(n.uid),
        node('div','',label(n),small(''),review(n,n.passage,n.revision,null,true)),node('div','',small(n.excerpt||'Chapter note'),n.text),when(n.created)])));
    }
    body.append(small('Active = at least 30 seconds. Text time is estimated while focused and pauses after 90 seconds idle. Background audio counts. Tracking begins after the new rules are enabled.'));
  }
  start();
}
