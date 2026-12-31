'use strict';
// Login state, Drive preview, logo, password change, back/forward
function showSession(u,role){currentUser={email:u.email,uid:u.uid};userRole=role;authBtn.textContent='🚪 Logout';userPill.textContent=u.email;userPill.classList.remove('hidden');document.getElementById('pwBtn').classList.remove('hidden')}
async function applySession(u){let role='student';try{const r=await fetch('/api/session-check',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await u.getIdToken()},body:'{"action":"session-check"}'});if(r.ok)role=(await r.json()).role;else toast('Server check fail: admin tools band hain')}catch(e){console.warn(e)}showSession(u,role);closeAuth();await syncCloudContent();render()}
function clearSession(){currentUser=null;userRole='guest';authBtn.textContent='🔐 Student Login';userPill.classList.add('hidden');document.getElementById('pwBtn').classList.add('hidden');render()}
if(fbAuth)fbAuth.onAuthStateChanged(u=>u?applySession(u):clearSession());
submitAuth=async function(mode){const email=(document.getElementById('authEmail')?.value||'').trim().toLowerCase(),pass=document.getElementById('authPass')?.value||'';if(!email)return toast('Email likhiye');if(!fbAuth)return toast('Firebase setup nahi hua');try{if(mode==='reset'){await fbAuth.sendPasswordResetEmail(email);return toast('Agar account hai to reset email jayega')}if(pass.length<6)return toast('Password kam se kam 6 characters');const c=mode==='signup'?await fbAuth.createUserWithEmailAndPassword(email,pass):await fbAuth.signInWithEmailAndPassword(email,pass);if(email===ADMIN_EMAIL.toLowerCase()&&!c.user.emailVerified){await c.user.sendEmailVerification();alert('Admin email verify kijiye (inbox dekhiye), phir logout karke dobara login kijiye.')}toast('Login successful')}catch(e){if(e.code==='auth/email-already-in-use'){openAuth('login','Account pehle se bana hai. Password daal kar login kijiye.');return}toast(e.code==='auth/invalid-credential'||e.code==='auth/wrong-password'?'Email ya password galat hai':e.code==='auth/too-many-requests'?'Bahut koshish ho gayi, thodi der baad':'Login fail hua')}};
async function changePassword(){closeDrawer();const u=fbAuth&&fbAuth.currentUser;if(!u)return openAuth();document.getElementById('authBox').innerHTML='<h2>🔑 Change Password</h2><input id="oldPw" type="password" placeholder="Purana password"><br><br><input id="newPw" type="password" placeholder="Naya password (8+)"><br><br><button class="ok" onclick="savePassword()">Save</button> <button class="secondary" onclick="closeAuth()">Close</button>';authModal.classList.remove('hidden')}
async function savePassword(){const u=fbAuth.currentUser,o=oldPw.value,n=newPw.value;if(n.length<8)return toast('Naya password 8+ characters');try{await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email,o));await u.updatePassword(n);closeAuth();toast('Password badal gaya')}catch(e){toast('Purana password check kijiye')}}
function driveUrl(u){const m=String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);return m?'https://drive.google.com/file/d/'+m[1]+'/preview':/^https:\/\//i.test(u)?u:''}
uploadSiteLogo=async function(){const f=document.getElementById('siteLogoFile')?.files?.[0];if(!f)return toast('Logo image chuniye');if(userRole!=='admin')return toast('Admin only');try{const img=await createImageBitmap(f),c=document.createElement('canvas');c.width=c.height=256;const s=Math.min(img.width,img.height);c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,256,256);const url=c.toDataURL('image/png');await fbDb.collection('siteSettings').doc('public').set({logoUrl:url},{merge:true});applySiteLogo(url);toast('Logo badal gaya')}catch(e){console.error(e);toast('Logo save nahi hua')}};
applySiteLogo=function(url){if(url)document.querySelectorAll('#academyLogo,.drawerHead img').forEach(i=>i.src=url)};
syncCloudContent=async function(){if(!fbDb)return;try{const cfg=await fbDb.collection('siteSettings').doc('public').get();if(cfg.exists)applySiteLogo(cfg.data().logoUrl);if(!currentUser)return;const snap=await fbDb.collection('academyContent').get();const m=new Map((state.content||[]).map(x=>[String(x.id),x]));snap.docs.forEach(d=>m.set(d.id,d.data()));state.content=[...m.values()];save()}catch(e){console.warn(e)}};
const oldDelete=deleteContent;deleteContent=function(i){oldDelete(i);if(userRole==='admin'&&fbDb&&!findById(i))fbDb.collection('academyContent').doc(String(i)).delete().catch(()=>toast('Cloud delete fail'))};
const oldEdit=editContent;editContent=function(i){oldEdit(i);if(userRole==='admin')cloudUpsertContent(findById(i))};
syncCloudContent();
// Admin ka naya content cloud me bhi save ho
for(const name of ['addMaterial','addMCQ','addChapter']){const old=window[name];if(old)window[name]=function(...a){const before=new Set(state.content.map(x=>x.id));old(...a);if(userRole==='admin')state.content.filter(x=>!before.has(x.id)).forEach(cloudUpsertContent)}}
// Admin: phone se PDF seedha Google Drive me upload
let driveClient=null;
const oldAdminForms=adminForms;
adminForms=function(){return '<div class="card"><h3>☁️ PDF Drive me Upload</h3><input id="dTitle" placeholder="Title"><input id="dFile" type="file" accept="application/pdf"><button class="ok" onclick="driveUpload()">Upload</button><p class="muted" id="dStatus">Upload hone par link wale sab log PDF dekh sakte hain.</p></div>'+oldAdminForms()};
function driveUpload(){const file=dFile.files[0],title=dTitle.value.trim(),cid=window.HC_CONFIG.googleClientId;if(userRole!=='admin')return toast('Admin only');if(!file||!title)return toast('Title aur PDF chuniye');if(file.type!=='application/pdf')return toast('Sirf PDF');if(!cid||!window.google)return toast('Google Client ID setup nahi hua');const path=getPath();driveClient=google.accounts.oauth2.initTokenClient({client_id:cid,scope:'https://www.googleapis.com/auth/drive.file',callback:t=>t.access_token?sendToDrive(t.access_token,file,title,path):toast('Drive permission nahi mili')});driveClient.requestAccessToken()}
async function sendToDrive(token,file,title,path){const status=m=>{const e=document.getElementById('dStatus');if(e)e.textContent=m},auth={Authorization:'Bearer '+token},json={...auth,'Content-Type':'application/json'};try{status('Upload ho raha hai...');const start=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',{method:'POST',headers:json,body:JSON.stringify({name:file.name,mimeType:'application/pdf'})});if(!start.ok)throw new Error('start '+start.status);const up=await fetch(start.headers.get('Location'),{method:'PUT',body:file});if(!up.ok)throw new Error('upload '+up.status);const {id:fid}=await up.json();const share=await fetch('https://www.googleapis.com/drive/v3/files/'+fid+'/permissions',{method:'POST',headers:json,body:'{"role":"reader","type":"anyone"}'});if(!share.ok)throw new Error('share '+share.status);const item={id:id(),type:'pdf',title,...path,url:'https://drive.google.com/file/d/'+fid+'/view',body:'',description:''};await fbDb.collection('academyContent').doc(String(item.id)).set(item);state.content.push(item);save();render();toast('PDF app me add ho gayi')}catch(e){console.error(e);status('Upload fail: '+e.message)}}
// ===== HC ADD EVERYWHERE : PART 1 =====
function hcMergeCustom(){
  (state.content||[]).forEach(x=>{
    if(x.type==='exam'&&x.name&&!exams.find(e=>e.name===x.name))
      exams.push({name:x.name,posts:[]});
    if(x.type==='post'&&x.exam&&x.name){
      let e=exams.find(v=>v.name===x.exam);
      if(!e){e={name:x.exam,posts:[]};exams.push(e)}
      if(!e.posts.includes(x.name))e.posts.push(x.name);
    }
  });
}
const hcOldSubjectsFor=subjectsFor;
subjectsFor=function(e,p){
  let a=[...hcOldSubjectsFor(e,p)];
  (state.content||[]).filter(x=>x.type==='subject'&&x.exam===e&&x.post===p)
    .forEach(x=>{if(!a.includes(x.name))a.push(x.name)});
  return a;
};
function hcSaveItem(item){
  state.content.push(item);save();
  if(fbDb)fbDb.collection('academyContent').doc(String(item.id)).set(item)
    .then(()=>toast('Added. All users can see it'))
    .catch(()=>toast('Cloud save failed. Check internet'));
  hcMergeCustom();render();
}
function hcPick(title,list){
  if(!list.length)return toast('Add the previous item first'),null;
  let n=prompt(title+'\n'+list.map((v,i)=>(i+1)+'. '+v).join('\n')+'\nType the number');
  return list[Number(n)-1]||null;
}
function hcAddExam(){
  let name=(prompt('New Exam name')||'').trim();
  if(name)hcSaveItem({id:id(),type:'exam',name,title:name});
}
function hcAddPost(){
  hcMergeCustom();
  let exam=hcPick('Select Exam',exams.map(e=>e.name));if(!exam)return;
  let name=(prompt('New Post name')||'').trim();
  if(name)hcSaveItem({id:id(),type:'post',exam,name,title:name});
}
function hcAddSubject(){
  hcMergeCustom();
  let exam=hcPick('Select Exam',exams.map(e=>e.name));if(!exam)return;
  let post=hcPick('Select Post',exams.find(e=>e.name===exam).posts);if(!post)return;
  let name=(prompt('Subject name')||'').trim();
  if(name)hcSaveItem({id:id(),type:'subject',exam,post,name,title:name});
}
function hcAddFolder(){
  hcMergeCustom();
  let exam=hcPick('Select Exam',exams.map(e=>e.name));if(!exam)return;
  let post=hcPick('Select Post',exams.find(e=>e.name===exam).posts);if(!post)return;
  let subject=hcPick('Select Subject',subjectsFor(exam,post));if(!subject)return;
  let parent=(prompt('Parent Folder name. Leave empty if none')||'').trim();
  let name=(prompt('Folder / Chapter name')||'').trim();
  if(name)hcSaveItem({id:id(),type:'chapter',exam,post,subject,chapter:parent,name,title:name});
}
function hcAddAnnouncement(){
  let title=(prompt('Announcement title')||'').trim();if(!title)return;
  let body=(prompt('Announcement message')||'').trim();
  hcSaveItem({id:id(),type:'announcement',title,body,at:Date.now()});
}
function hcShowAnnouncements(){
  let box=document.getElementById('notices');if(!box)return;
  let a=(state.content||[]).filter(x=>x.type==='announcement')
    .sort((x,y)=>(y.at||0)-(x.at||0)).slice(0,3);
  if(a.length)box.innerHTML=a.map(x=>
    '<div class="notice"><b>📢 '+esc(x.title)+'</b><br>'+esc(x.body||'')+'</div>'
  ).join('')+box.innerHTML;
}
function hcAddButton(){
  let b=document.getElementById('hcAddBtn');
  if(!b){
    b=document.createElement('button');b.id='hcAddBtn';b.textContent='➕ Add';
    b.style.cssText='position:fixed;right:14px;bottom:150px;z-index:60;border-radius:999px;padding:14px 18px;box-shadow:0 4px 16px #0004';
    b.onclick=()=>{
      let n=prompt('What do you want to add?\n1. New Exam\n2. New Post\n3. Subject\n4. Folder / Chapter\n5. Announcement\nType the number');
      [null,hcAddExam,hcAddPost,hcAddSubject,hcAddFolder,hcAddAnnouncement][Number(n)]?.();
    };

    document.body.appendChild(b);
  }
  b.style.display=userRole==='admin'?'block':'none';
}
const hcOldRender=render;
render=function(){hcMergeCustom();hcOldRender();hcShowAnnouncements();hcAddButton()};
hcMergeCustom();render();
// ===== HC ADMIN FIX + ADD MENU : PART 2 =====
applySession=async function(u){
  let role=(u.email&&typeof ADMIN_EMAIL!=='undefined'&&
    u.email.toLowerCase()===String(ADMIN_EMAIL).toLowerCase())?'admin':'student';
  showSession(u,role);closeAuth();
  await syncCloudContent();render();
  if(role==='admin')toast('Admin login successful');
};
function hcAddDocument(){
  hcMergeCustom();
  let exam=hcPick('Select Exam',exams.map(e=>e.name));if(!exam)return;
  let post=hcPick('Select Group / Post',exams.find(e=>e.name===exam).posts);if(!post)return;
  let subject=hcPick('Select Subject',subjectsFor(exam,post));if(!subject)return;
  let chapter=(prompt('Folder name. Leave empty if none')||'').trim();
  let title=(prompt('Document title')||'').trim();if(!title)return;
  let url=(prompt('Paste PDF / Document link')||'').trim();if(!url)return;
  hcSaveItem({id:id(),type:'pdf',exam,post,subject,chapter,title,name:title,url,body:'',description:''});
}
hcAddButton=function(){
  let b=document.getElementById('hcAddBtn');
  if(!b){
    b=document.createElement('button');b.id='hcAddBtn';b.textContent='➕ Add';
    b.style.cssText='position:fixed;right:14px;bottom:150px;z-index:60;border-radius:999px;padding:14px 18px;box-shadow:0 4px 16px #0004';
    document.body.appendChild(b);
  }
  b.onclick=()=>{
    let n=prompt('What do you want to add?\n1. New Exam\n2. Group / Post\n3. Subject\n4. Folder\n5. Sub Folder\n6. Add Document\n7. Notification\nType the number');
    [null,hcAddExam,hcAddPost,hcAddSubject,hcAddFolder,hcAddFolder,hcAddDocument,hcAddAnnouncement][Number(n)]?.();
  };
  b.style.display=userRole==='admin'?'block':'none';
};
if(window.fbAuth&&fbAuth.currentUser)applySession(fbAuth.currentUser);
render();
