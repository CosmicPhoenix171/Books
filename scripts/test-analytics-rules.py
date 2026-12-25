"""Run against a local Realtime Database emulator with synthetic principals."""
import base64, json, urllib.request, urllib.error
from pathlib import Path
base='http://127.0.0.1:9123/'
def jwt(uid):
    def enc(obj): return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
    claims=dict(sub=uid,user_id=uid,email=uid+'@example.org',email_verified=True,
                firebase=dict(sign_in_provider='google.com'),aud='demo-books',iat=1,exp=4102444800)
    if uid=='unverified': claims.update(email='author@example.org',email_verified=False)
    if uid=='password': claims.update(email='author@example.org',firebase=dict(sign_in_provider='password'))
    if uid.startswith('guest'): claims=dict(sub=uid,user_id=uid,provider_id='anonymous',firebase=dict(sign_in_provider='anonymous'),aud='demo-books',iat=1,exp=4102444800)
    return enc(dict(alg='none',typ='JWT'))+'.'+enc(claims)+'.'
def call(uid,path,body=None,method='GET',allow=True):
    headers={'Content-Type':'application/json'}
    if uid=='owner': headers['Authorization']='Bearer owner'
    req=urllib.request.Request(base+path+'.json?ns=demo-books'+('&auth='+jwt(uid) if uid and uid!='owner' else ''),None if body is None else json.dumps(body).encode(),headers,method=method)
    try:
        with urllib.request.urlopen(req) as response: status=response.status
    except urllib.error.HTTPError as e:
        status=e.code
        if status not in (401,403): raise ValueError(e.read())
    assert (status==200)==allow,(uid,method,path,status,allow)
rules=json.loads(Path('firebase/book-notes.rules.json').read_text().replace('__ADMIN_EMAIL__','author@example.org'))
call('owner','.settings/rules',rules,'PUT')
call('owner','',{},'PUT')
for u in [None,'alex','unverified','password','guest1']: call(u,'readerAdmin',u,'PUT',False)
call('author','readerAdmin','alex','PUT',False)
call('author','readerActivity',allow=False)
call('author','readerAdmin','author','PUT')
event=dict(uid='alex',book='atherien',chapter=3,mode='text',revision='a'*16,ms=5000,at={'.sv':'timestamp'},
           session='s'*20,total=124,to=10,**{'from':1,'next':True})
for u in [None,'alex','unverified','password','author']:
    for path in ['readerActivity','readerProgress','readerDaily','readerPermissions/analytics/'+str(u)]:
        call(u,path,allow=u=='author')
    call(u,'readerDaily/day',{'seconds':1},'PUT',False)
    call(u,'readerActivity/'+'a'*20,{**event,'uid':u},'PUT',u=='alex')
call('alex','readerActivity/'+'a'*20,allow=False)
call('alex','readerActivity/'+'a'*20,event,'PUT',False)
call('alex','readerActivity/'+'a'*20,None,'DELETE',False)
for patch in [dict(uid='bob'),dict(extra='invalid'),dict(at=100),dict(mode='video'),dict(ms=60001),dict(to=125)]:
    call('alex','readerActivity/'+'b'*20,{**event,**patch},'PUT',False)
call('alex','readerActivity/'+'c'*20,{**event,'mode':'finished','ms':0},'PUT')
call('alex','readerActivity/'+'d'*20,{**event,'mode':'audio'},'PUT')
call('alex','readerPermissions/features')
call('alex','readerPermissions/analytics/author',allow=False)
pos=dict(index=2,excerpt='A passage',updatedAt={'.sv':'timestamp'})
progress=dict(handle='alex',ownerUid='alex',atherien=dict(bookmarks={'3':pos},reading={'3':pos},chapters={'3':dict(**pos,kind='audio',url='/Books/test/',seconds=12)}))
call('alex','',{'readerProgressKeys/alex':'alex~2','readerProgress/alex~2':progress},'PATCH')
call('bob','readerProgress/alex~2',allow=False)
call('author','readerProgressKeys/alex')
note='bookReaderNotes/atherien/3/sample'
call('alex',note,dict(uid='alex',text='hello',created={'.sv':'timestamp'},excerpt='passage',revision='a'*16,passage=2),'PUT')
for uid in ['alex','author','bob',None]:
    call(uid,note,allow=uid in ('alex','author'))
    call(uid,note,{'text':'edit'},'PATCH',uid in ('alex','author'))
print('Passed guest, reader, admin, unverified, provider, spoof, replay, validation, progress and note checks.')
daily='readerDaily/2020-01-01/atherien'
summary=dict(text=5000,audio=0,active=0)
call('alex',daily,summary,'PUT',False)
call('author','readerActivity/'+'a'*20,None,'DELETE',False)
old='readerActivity/'+'z'*20
call('owner',old,{**event,'at':100},'PUT')
call('author','',{old:None,daily:summary},'PATCH')
call('author',daily,summary,'PUT',False)
print('Passed archive permissions and atomic daily maintenance.')
call('owner','readerTestAccounts/tester',True,'PUT')
call('alex','readerTestAccounts',allow=False)
call('author','readerTestAccounts')
call('tester','readerActivity/'+'t'*20,{**event,'uid':'tester'},'PUT',False)
def claim(uid,owner,key,handle,allow): call(uid,'',{'readerProgressKeys/'+owner:key,'readerProgress/'+key:dict(handle=handle,ownerUid=owner)},'PATCH',allow)
claim('guest1','name_nova','Nova','Nova',False)
for bad in ['name_x','name_No','alex','name_a b']: call('guest1','usernameSessions/guest1',bad,'PUT',False)
call('alex','usernameSessions/alex','name_nova','PUT',False)
call('guest2','usernameSessions/guest1','name_nova','PUT',False)
for uid in ['guest1','guest2']: call(uid,'usernameSessions/'+uid,'name_nova','PUT')
call('guest3','usernameSessions/guest3','name_other','PUT')
claim('guest1','name_nova','Other','Other',False)
claim('guest1','name_nova','Nova','Nova',True)
shared='bookReaderNotes/atherien/3/shared'
call('guest1',shared,dict(uid='name_nova',text='hello',created={'.sv':'timestamp'},excerpt='passage'),'PUT')
for uid,allow in [('guest1',True),('guest2',True),('guest3',False),('alex',False),('author',True),(None,False)]:
    call(uid,shared,allow=allow)
    if uid!='author': call(uid,'readerProgress/Nova',allow=allow)
call('guest2','readerActivity/'+'g'*20,{**event,'uid':'name_nova'},'PUT')
call('guest3','readerActivity/'+'h'*20,{**event,'uid':'name_nova'},'PUT',False)
for path in ['readerActivity','readerProgress','readerDaily','readerPermissions/admin','bookReaderNotes/atherien/3',note]: call('guest1',path,allow=False)
print('Passed username login checks.')
