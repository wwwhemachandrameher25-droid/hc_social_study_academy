// ===== HC PART 3 : LOGIN FIX + SHARE + FILE UPLOAD =====
// Is poore code ko purani file ke sabse NEECHE paste karein
const HC_ADMIN='hemachandrameher25@gmail.com';
const hcIsAdminMail=e=>String(e||'').trim().toLowerCase()===HC_ADMIN;

// --- Login fix ---
applySession=async function(u){
  let user=u;
  try{
    if(hcIsAdminMail(u.email)){
      await u.reload();user=fbAuth.currentUser||u;
      if(user.emailVerified)await user.getIdToken(true);
    }
  }catch(e){console.warn(e)}
  const role=hcIsAdminMail(user.email)&&user.emailVerified?'admin':'student';
  showSession(user,role);closeAuth();
  await syncCloudContent();render();
  if(role==='admin')toast('Admin login successful');
  else if(hcIsAdminMail(user.email))toast('Email verify karein, phir logout karke login karein');
};

submitAuth=async function(mode){
  const email=(document.getElementById('authEmail')?.value||'').trim().toLowerCase();
  const pass=document.getElementById('authPass')?.value||'';
  if(!email)return toast('Email likhiye');
  if(!fbAuth)return toast('Firebase setup nahi hua');
  try{
    if(mode==='reset'){
      await fbAuth.sendPasswordResetEmail(email);
      return toast('Account hai to reset email jayega');
    }
    if(pass.length<6)return toast('Password kam se kam 6 characters');
    const c=mode==='signup'
      ?await fbAuth.createUserWithEmailAndPassword(email,pass)
      :await fbAuth.signInWithEmailAndPassword(email,pass);
    if(hcIsAdminMail(email)&&!c.user.emailVerified){
      await c.user.sendEmailVerification();
      alert('Verification email bheja hai. Inbox/Spam me link dabayein, phir logout karke dobara login karein.');
    }else toast('Login successful');
  }catch(e){
    console.error(e);
    if(e.code==='auth/email-already-in-use')
      return openAuth('login','Account pehle se hai. Password daal kar login karein.');
    const msg={
      'auth/invalid-credential':'Email/password galat hai, ya account nahi bana (Sign up karein)',
      'auth/invalid-login-credentials':'Email/password galat hai, ya account nahi bana (Sign up karein)',
      'auth/wrong-password':'Password galat hai',
      'auth/user-not-found':'Account nahi hai. Pehle Sign up karein',
      'auth/operation-not-allowed':'Firebase me Email/Password login ON karein',
      'auth/unauthorized-domain':'Firebase Authorized domains me apni site add karein',
      'auth/network-request-failed':'Internet check karein',
      'auth/too-many-requests':'Bahut koshish ho gayi, thodi der baad'
    };
    toast(msg[e.code]||'Login fail: '+(e.code||e.message));
  }
};

// --- Share button (sabke liye) ---
async function hcShare(){
  const data={title:document.title,text:'Hamara study app dekhiye',url:location.origin+location.pathname};
  try{
    if(navigator.share)await navigator.share(data);
    else{await navigator.clipboard.writeText(data.url);toast('Link copy ho gaya')}
  }catch(e){if(e.name!=='AbortError')prompt('Ye link copy karein',data.url)}
}
(function(){
  const b=document.createElement('button');
  b.id='hcShareBtn';b.textContent='📤 Share';b.onclick=hcShare;
  b.style.cssText='position:fixed;right:14px;bottom:215px;z-index:60;border-radius:999px;padding:14px 18px;box-shadow:0 4px 16px #0004';
  document.body.appendChild(b);
})();

// --- File upload (sirf admin) ---
function hcUploadFile(){
  if(userRole!=='admin')return toast('Admin only');
  hcMergeCustom();
  const exam=hcPick('Select Exam',exams.map(e=>e.name));if(!exam)return;
  const post=hcPick('Select Group / Post',exams.find(e=>e.name===exam).posts);if(!post)return;
  const subject=hcPick('Select Subject',subjectsFor(exam,post));if(!subject)return;
  const chapter=(prompt('Folder name. Leave empty if none')||'').trim();

  document.getElementById('hcUpBox')?.remove();
  const box=document.createElement('div');
  box.id='hcUpBox';
  box.style.cssText='position:fixed;inset:0;z-index:100;background:#0008;display:flex;align-items:center;justify-content:center;padding:16px';
  box.innerHTML='<div class="card" style="width:100%;max-width:360px;background:#fff;color:#111">'+
    '<h3>📁 File Upload</h3>'+
    '<input id="hcTitle" placeholder="Title"><br><br>'+
    '<input id="hcFile" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,image/*"><br><br>'+
    '<button class="ok" id="hcUpGo">Upload</button> '+
    '<button class="secondary" id="hcUpClose">Close</button>'+
    '<p id="hcUpStatus"></p></div>';
  document.body.appendChild(box);
  document.getElementById('hcUpClose').onclick=()=>box.remove();
  document.getElementById('hcUpGo').onclick=()=>{
    const title=document.getElementById('hcTitle').value.trim();
    const file=document.getElementById('hcFile').files[0];
    const cid=window.HC_CONFIG?.googleClientId;
    if(!title||!file)return toast('Title aur file chuniye');
    if(!cid||!window.google)return toast('Google Client ID setup nahi hua');
    google.accounts.oauth2.initTokenClient({
      client_id:cid,
      scope:'https://www.googleapis.com/auth/drive.file',
      callback:t=>t.access_token
        ?hcSendFile(t.access_token,file,{title,exam,post,subject,chapter})
        :toast('Drive permission nahi mili')
    }).requestAccessToken();
  };
}

async function hcSendFile(token,file,info){
  const status=m=>{const e=document.getElementById('hcUpStatus');if(e)e.textContent=m};
  const auth={Authorization:'Bearer '+token};
  const json={...auth,'Content-Type':'application/json'};
  const btn=document.getElementById('hcUpGo');
  if(btn)btn.disabled=true;
  try{
    status('Upload ho raha hai...');
    const start=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',{
      method:'POST',headers:json,
      body:JSON.stringify({name:file.name,mimeType:file.type||'application/octet-stream'})
    });
    if(!start.ok)throw new Error('start '+start.status);
    const up=await fetch(start.headers.get('Location'),{method:'PUT',body:file});
    if(!up.ok)throw new Error('upload '+up.status);
    const {id:fid}=await up.json();
    const share=await fetch('https://www.googleapis.com/drive/v3/files/'+fid+'/permissions',{
      method:'POST',headers:json,body:'{"role":"reader","type":"anyone"}'
    });
    if(!share.ok)throw new Error('share '+share.status);
    const item={id:id(),type:'pdf',...info,name:info.title,
      url:'https://drive.google.com/file/d/'+fid+'/view',body:'',description:''};
    await fbDb.collection('academyContent').doc(String(item.id)).set(item);
    state.content.push(item);save();render();
    document.getElementById('hcUpBox')?.remove();
    toast('File add ho gayi');
  }catch(e){
    console.error(e);status('Upload fail: '+e.message);
    if(btn)btn.disabled=false;
  }
}

// --- Add menu (sirf admin) ---
hcAddButton=function(){
  let b=document.getElementById('hcAddBtn');
  if(!b){
    b=document.createElement('button');b.id='hcAddBtn';b.textContent='➕ Add';
    b.style.cssText='position:fixed;right:14px;bottom:150px;z-index:60;border-radius:999px;padding:14px 18px;box-shadow:0 4px 16px #0004';
    document.body.appendChild(b);
  }
  b.onclick=()=>{
    const n=prompt('What do you want to add?\n1. New Exam\n2. Group / Post\n3. Subject\n4. Folder\n5. Sub Folder\n6. Document Link\n7. Notification\n8. Upload File (phone se)\nType the number');
    [null,hcAddExam,hcAddPost,hcAddSubject,hcAddFolder,hcAddFolder,hcAddDocument,hcAddAnnouncement,hcUploadFile][Number(n)]?.();
  };
  b.style.display=userRole==='admin'?'block':'none';
};

if(typeof fbAuth!=='undefined'&&fbAuth&&fbAuth.currentUser)applySession(fbAuth.currentUser);
render();
