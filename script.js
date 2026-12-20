(function () {
  'use strict';
  const Q = Questionnaire;
  Q.fields.find(f=>f.id==='fb_nickname').required=false;
  Q.fields.find(f=>f.id==='birth_details').label='出生日期與時辰';
  const config = window.SiteConfig;
  const $ = id => document.getElementById(id);
  const steps = [
    {id:'intro',title:'報名須知',description:'先了解報名方式，再為自己許一份好願。'},
    {id:'services',title:'選擇祈福項目',description:'一次為一位祈福人報名。兩項可同時選擇，合計 NT$600。'},
    {id:'person',title:'祈福人資料',description:'以下資料用於祈福疏文，請仔細確認。標示「必填」的欄位請完整填寫。'},
    {id:'prayer',title:'您的良緣祈願',description:'讓宮方了解您的祈願，以及是否需要符令。'},
    {id:'contact',title:'聯絡與寄送',description:'請填寫可聯絡的電話與正確收件地址。'},
    {id:'payment',title:'匯款資訊與其他意見',description:'可以先報名後匯款；請提供預計使用或已使用的匯款帳號後五碼。'},
    {id:'review',title:'確認您的報名',description:'請核對以下資料。送出後若需更正，請提供報名編號聯絡宮方。'}
  ];
  const hints = {
    birth_details:'直接打數字，月和日各兩碼。民國 80 年 5 月 12 日打 800512，西元則打 19910512。也可輸入中文，農曆閏月請註明。',
    residential_address:'祈福疏文使用的住址。',
    phone:'可填手機或市話。國際電話可加國碼，分機可用 #。',
    fb_nickname:'請填寫您的 FB 暱稱，以利宮方後續聯繫及核對報名資料',
    transfer_last5:'必須為 5 位數字，開頭為 0 也請保留。尚未匯款可填預計使用帳號的後五碼；若付款時換用其他帳號，請聯絡宮方更正。',
    comment:'非必填，最多 1,000 字。請勿填寫密碼、完整金融帳號或不必要的個資。'
  };
  let answers=Q.clean({}), current='intro', responseId='', dirty=false, finished=false;
  let pendingPayload=null, busy=false, composing=false, compositionEndedAt=-Infinity;
  const safe=(text)=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => 'NT$ '+value.toLocaleString('en-US');
  const activeSteps = ()=>steps.filter(s=>s.id!=='prayer'||answers.service_relationship);
  function endpointValid() { return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(config.apiUrl); }
  function configured() { return config.acceptingResponses===true && endpointValid() && config.bankName && /^\d{3}$/.test(config.bankCode) && /^\d{6,20}$/.test(config.bankAccount) && config.retentionNotice && config.contactText; }
  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(16)); bytes[6]=(bytes[6]&15)|64; bytes[8]=(bytes[8]&63)|128;
    const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  }
  function inputMarkup(f) {
    const visible=Q.applicable(f,answers);
    const required=!!(f.required || f.when);
    const marker=required?'<span class="required">必填</span>':'<span class="optional">非必填</span>';
    const hint=hints[f.id]?'<p class="hint" id="hint-'+f.id+'">'+safe(hints[f.id])+'</p>':'';
    const desc=(hints[f.id]?'hint-'+f.id+' ':'')+'error-'+f.id;
    if(f.options) return '<fieldset class="field" id="field-'+f.id+'" '+(!visible?'hidden':'')+'><legend>'+safe(f.label)+marker+'</legend><div class="options">'+Object.entries(f.options).map(([value,label],i)=>'<label class="choice"><input type="radio" id="'+f.id+(i?'-'+i:'')+'" name="'+f.id+'" value="'+safe(value)+'" '+(answers[f.id]===value?'checked ':'')+(required?'required ':'')+'aria-describedby="'+desc+'"><span>'+safe(label)+'</span></label>').join('')+'</div>'+hint+'<p class="field-error" id="error-'+f.id+'" hidden></p></fieldset>';
    const attrs='id="'+f.id+'" name="'+f.id+'" class="text-input" maxlength="'+f.max+'" aria-describedby="'+desc+'" '+(required?'required ':'');
    const input=f.id==='comment'?'<textarea '+attrs+' rows="4">'+safe(answers[f.id])+'</textarea>':'<input '+attrs+' type="'+(f.id==='phone'?'tel':'text')+'" '+(f.id==='transfer_last5'?'inputmode="numeric" pattern="[0-9]{5}" ':'')+'value="'+safe(answers[f.id])+'">';
    return '<div class="field" id="field-'+f.id+'" '+(!visible?'hidden':'')+'><label for="'+f.id+'">'+safe(f.label)+marker+'</label>'+input+hint+'<p class="field-error" id="error-'+f.id+'" hidden></p>'+(f.id==='birth_details'?hourPicker():'')+'</div>';
  }
  function birthText(value,calendar){
    const raw=value.trim().replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248))
      .replace(/^(民國|西元)(\d+)年(\d+)月(\d+)日(?=\s*(?:[子丑寅卯辰巳午未申酉戌亥吉]時)?$)/,(_,era,y,m,d)=> (era==='西元'?y.padStart(4,'0'):y)+'/'+m+'/'+d);
    const m=raw.match(/^([\d\s./-]+?)\s*([子丑寅卯辰巳午未申酉戌亥吉]時)?$/);
    if(!m)return raw;
    const d=m[1].match(/^(\d{2,4})(\d{2})(\d{2})$/)||m[1].match(/^(\d{1,4})[\s./-]+(\d{1,2})[\s./-]+(\d{1,2})$/);
    if(!d)return null;
    const roc=d[1].length<4, year=+d[1]+(roc?1911:0), month=+d[2], day=+d[3];
    if(!+d[1]||year>new Date().getFullYear()||month<1||month>12||day<1||day>(calendar==='solar'?new Date(year,month,0).getDate():calendar==='lunar'?30:31))return null;
    return (roc?'民國':'西元')+Number(d[1])+'年'+month+'月'+day+'日'+(m[2]?' '+m[2]:'');
  }
  function splitBirth(text){
    const match=text.trim().match(/([子丑寅卯辰巳午未申酉戌亥吉]時)$/);
    return match?[text.trim().slice(0,-2).trim(),match[1]]:[text.trim(),''];
  }
  function hourPicker(){
    const hh=n=>String(n%24).padStart(2,'0');
    return '<p class="hint" id="birth-preview" role="status"></p><label for="hour-picker">出生時辰<span class="optional">非必填</span></label><select class="text-input" id="hour-picker"><option value="">選擇出生時辰</option><option value="吉時">吉時（不清楚出生時辰）</option>'+
      [...'子丑寅卯辰巳午未申酉戌亥'].map((v,i)=>'<option value="'+v+'時">'+v+'時（'+hh(i*2+23)+':00–'+hh(i*2)+':59）</option>').join('')+'</select>';
  }
  $('step-body').addEventListener('change',e=>{
    if(e.target.id==='hour-picker')recordInput({target:$('birth_details')});
  });
  function addCopy(container){
    const button=document.createElement('button'), status=document.createElement('span');
    button.type='button';button.className='button secondary';button.textContent='複製收款帳號';
    status.setAttribute('role','status');
    button.addEventListener('click',async()=>{
      try{
        await navigator.clipboard.writeText(config.bankAccount);
        status.textContent=' 已複製帳號';
      }catch{
        const input=document.createElement('input');
        input.readOnly=true;input.value=config.bankAccount;input.className='text-input';
        input.setAttribute('aria-label','手動複製收款帳號');
        status.textContent=' 請長按或按 Ctrl+C 複製';
        status.append(input);input.focus();input.select();
      }
    });
    container.after(button,status);
  }
  function intro() {
    return '<ul class="intro-list"><li>良緣祈願與消災植福補財庫，每項每人結緣金 <strong>NT$300</strong>；兩項一同報名為 <strong>NT$600</strong>。</li><li>可以先報名再匯款。請先備妥預計使用或已使用的匯款帳號後五碼，方便後續查帳。</li><li>匯款後請依說明回報宮方，所有報名都需經人工核款。</li></ul><details class="privacy-details" open><summary>個人資料使用說明</summary><p>資料接收與使用者：九老爺代天宮。您填寫的姓名、生辰、地址、電話及匯款核對資訊，將用於本次祈福、疏文、寄送、聯絡及核款，透過 Google Apps Script 寫入宮方管理的私人 Google Sheets。</p><p>保存與刪除：'+safe(config.retentionNotice || '宮方尚未公告保存期限；公告完成前不開放正式收件。')+'</p><p>資料查詢、更正、刪除或其他聯絡：'+safe(config.contactText || '待宮方補充公開聯絡方式。')+'</p><p>必填資料未提供時無法完成此線上報名。備註可不填。本網站程式不主動收集 IP、裝置指紋或瀏覽器識別資訊；網站及 Google 服務供應商仍依其服務政策處理必要的連線資料。</p></details><label class="choice"><input type="checkbox" id="consent" name="consent" '+(answers.consent?'checked ':'')+'required aria-describedby="error-consent"><span>我已閱讀並同意以上資料使用說明，願意提供資料辦理本次報名。<span class="required">必填</span></span></label><p id="error-consent" class="field-error" hidden></p>';
  }
  let schedule, loadedAt, fetching=false;
  const serviceKeys=['service_wealth','service_relationship'];
  function updateWindows(){
    if(current!=='services')return;
    const at=schedule?new Date(schedule.now+performance.now()-loadedAt+28800000).toISOString().slice(0,16):'';
    let any=false;
    serviceKeys.forEach((key,i)=>{
      const box=$(key),w=schedule?.items[i];
      const status=!w?(fetching?'讀取報名時間中…':'無法讀取，請重試'):!schedule.enabled||w.pause?'暫停報名':w.start&&at<w.start?w.start.replace('T',' ')+' 開放':w.end&&at>=w.end?'已截止':'';
      box.disabled=!!status;
      if(!status)any=true;
      box.closest('label').querySelector('small').textContent=status||('開放報名'+(w.end?' · '+w.end.replace('T',' ')+' 截止':''));
      if(status&&w&&answers[key]){box.checked=false;answers[key]=false;$('schedule-note').textContent='報名時間已變更，請重新確認項目和金額。';}
    });
    $('service-total').textContent=money(Q.amount(answers));
    $('next').disabled=!any;
    $('load-times').disabled=fetching;
  }
  async function loadWindows(){
    if(fetching)return;
    fetching=true;updateWindows();
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
    try{
      const r=await fetch(config.apiUrl+'?schedule='+Date.now(),{credentials:'omit',signal:ctrl.signal});
      const w=(await r.json()).schedule;
      if(!w||!Number.isFinite(w.now)||w.items.length!==2)throw Error();
      schedule=w;loadedAt=performance.now();
    }catch{schedule=null}
    finally{clearTimeout(timer);fetching=false;updateWindows()}
  }
  setInterval(()=>{if(current==='services'&&!document.hidden)updateWindows()},1000);
  setInterval(()=>{if(current==='services'&&!document.hidden)loadWindows()},60000);
  function services() {
    return '<div class="options">'+[
      ['service_relationship','良緣祈願','求姻緣、求事業桃花、好人緣'],
      ['service_wealth','消災植福補財庫','消災植福・補財庫']
    ].map(([id,title,description])=>'<label class="choice service"><input type="checkbox" name="'+id+'" id="'+id+'" '+(answers[id]?'checked ':'')+'aria-describedby="error-'+id+'"><span class="choice-copy"><strong>'+title+'</strong><small>'+description+'</small></span><span class="price">NT$300</span></label><p id="error-'+id+'" class="field-error" hidden></p>').join('')+'</div><div class="total"><span>本次結緣金</span><strong id="service-total">'+money(Q.amount(answers))+'</strong></div><p class="hint">請至少選擇一項。下一頁的基本資料適用於您選擇的所有項目。</p>';
  }
  function bankInfo() {
    return '<div class="info-box"><h3>銀行匯款</h3><dl class="bank-info"><dt>銀行</dt><dd>'+safe(config.bankName||'待公告')+'</dd><dt>銀行代碼</dt><dd>'+safe(config.bankCode||'待公告')+'</dd><dt>收款帳號</dt><dd>'+safe(config.bankAccount||'待公告')+'</dd>'+(config.accountName?'<dt>戶名</dt><dd>'+safe(config.accountName)+'</dd>':'')+'<dt>本次結緣金</dt><dd><strong>'+money(Q.amount(answers))+'</strong></dd></dl><p>完成匯款後，請將繳費證明私訊<a href="'+safe(config.facebookUrl)+'" target="_blank" rel="noopener noreferrer">宮方 FB 粉絲團</a>。沒有 FB 者請使用宮方聯絡方式：'+safe(config.contactText||'待公告')+'。</p><p><strong>報名送出不代表款項已入帳。</strong>請勿提供完整金融帳號或網銀密碼。</p></div>';
  }
  function display(f) {
    if(f.id==='fb_nickname'&&!answers.fb_nickname)return '無';
    const v=answers[f.id];
    if(f.id==='mailing_address' && answers.mailing_same_as_home==='yes') return answers.residential_address;
    if(f.type==='boolean') return v?'是':'否';
    return f.options ? (f.options[v]||'未填寫') : (v||'未填寫');
  }
  function review() {
    let html='<div class="total"><span>本次結緣金</span><strong>'+money(Q.amount(answers))+'</strong></div>';
    activeSteps().filter(s=>!['intro','review'].includes(s.id)).forEach(s=>{
      const fs=Q.fields.filter(f=>f.step===s.id && Q.applicable(f,answers));
      html+='<section class="review-group"><div class="review-heading"><h3>'+safe(s.title)+'</h3><button type="button" class="edit" data-edit="'+s.id+'" aria-label="修改'+safe(s.title)+'">修改</button></div><dl>'+fs.map(f=>'<dt>'+safe(f.label)+'</dt><dd>'+safe(display(f))+'</dd>').join('')+'</dl></section>';
    });
    return html+'<div class="info-box">資料送出後，由宮方人工核款。若尚未匯款，可於報名完成後再依收款資訊辦理。</div>';
  }
  function updateProgress() {
    const list=activeSteps(), i=list.findIndex(s=>s.id===current), percent=Math.round(i/(list.length-1)*100);
    $('step-count').textContent='第 '+(i+1)+'／'+list.length+' 步'; $('progress-text').textContent=percent+'%'; $('progress').value=percent;
    $('step-list').innerHTML=list.map((s,n)=>'<li '+(s.id===current?'aria-current="step"':'')+'><span class="number">'+(n+1)+'</span>'+safe(s.title)+'</li>').join('');
    $('side-amount').textContent=money(Q.amount(answers));
    if($('service-total')) $('service-total').textContent=money(Q.amount(answers));
  }
  function render(focus=true) {
    const step=steps.find(s=>s.id===current);
    $('section-kicker').textContent=current==='review'?'REVIEW YOUR REGISTRATION':'九老爺代天宮 · 線上報名';
    $('section-title').textContent=step.title; $('section-description').textContent=step.description;
    $('step-body').innerHTML=current==='intro'?intro():current==='services'?services():current==='review'?review():(current==='payment'?bankInfo():'')+Q.fields.filter(f=>f.step===current).map(inputMarkup).join('');
    if(current==='payment')addCopy(document.querySelector('#step-body .bank-info'));
    if(current==='person'){
      const input=$('birth_details');
      [input.value,$('hour-picker').value]=splitBirth(answers.birth_details);
      input.labels[0].firstChild.nodeValue='出生日期';
      input.placeholder='例如 800512 或 19910512';
      input.inputMode='numeric';
      const toggle=document.createElement('button');
      toggle.type='button';toggle.className='edit';toggle.textContent='改用中文鍵盤';
      toggle.onclick=()=>{
        input.inputMode=input.inputMode==='numeric'?'text':'numeric';
        toggle.textContent=input.inputMode==='numeric'?'改用中文鍵盤':'改用數字鍵盤';
        input.focus();
      };
      input.after(toggle);
    }
    $('back').hidden=current==='intro'; $('next').hidden=current==='review'; $('submit').hidden=current!=='review';
    $('next').textContent=current==='intro'?'開始填寫 →':'下一步 →';
    $('next').disabled=false;
    if(current==='services'){
      $('step-body').insertAdjacentHTML('beforeend','<p id="schedule-note" role="status">時間均以台灣時間為準，以送出時的開放狀態為準。</p><button class="edit" id="load-times" type="button">重新讀取報名時間</button>');
      $('load-times').onclick=loadWindows;updateWindows();loadWindows();
    }
    $('error-summary').hidden=true; $('submission-state').replaceChildren();
    updateConditional(); updateProgress();
    if(focus) $('section-title').focus();
  }
  function updateConditional() {
    Q.fields.filter(f=>f.step===current&&f.when).forEach(f=>{
      const wrapper=$('field-'+f.id); if(!wrapper)return;
      const applicable=Q.applicable(f,answers); wrapper.hidden=!applicable;
      wrapper.querySelectorAll('input,textarea').forEach(el=>{el.disabled=!applicable;el.required=applicable; if(!applicable) {if(el.type==='radio')el.checked=false;else el.value='';}});
    });
  }
  function clearErrors() {
    $('error-summary').hidden=true;
    document.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
    document.querySelectorAll('.field-error').forEach(el=>{el.hidden=true;el.textContent='';});
  }
  function showErrors(errors) {
    clearErrors();
    errors.forEach(e=>{
      const target=$('error-'+e.id);if(target){target.textContent=e.message;target.hidden=false;}
      document.querySelectorAll('[name="'+e.id+'"]').forEach(el=>el.setAttribute('aria-invalid','true'));
    });
    $('error-summary').innerHTML='<p><strong>請先修正以下 '+errors.length+' 個欄位：</strong></p><ul>'+errors.map(e=>'<li><a href="#'+safe(e.id)+'" data-error-step="'+e.step+'" data-error-id="'+e.id+'">'+safe(e.message)+'</a></li>').join('')+'</ul>';
    $('error-summary').hidden=false; $('error-summary').focus();
  }
  function recordInput(e) {
    if(busy || pendingPayload)return;
    const el=e.target, field=Q.fields.find(f=>f.id===el.name); if(!field)return;
    answers[field.id]=field.type==='boolean'?el.checked:el.value;
    if(field.id==='birth_details'||field.id==='birth_calendar'){
      const input=$('birth_details'), picker=$('hour-picker');
      const [date,typedHour]=splitBirth(input.value);
      if(typedHour){input.value=date;picker.value=typedHour;}
      answers.birth_details=[date,picker.value].filter(Boolean).join(' ');
      const preview=birthText(date,answers.birth_calendar);
      $('birth-preview').textContent=preview&&preview!==date?'日期確認：'+preview:'';

    }
    // Do not trim the active input on every keystroke; preserve typing and caret position.
    Q.fields.forEach(f=>{if(!Q.applicable(f,answers))answers[f.id]='';});
    dirty=true; updateConditional();updateProgress();clearErrors();
  }
  $('step-body').addEventListener('compositionstart',()=>{composing=true;dirty=true;});
  $('step-body').addEventListener('compositionend',e=>{
    composing=false;compositionEndedAt=performance.now();recordInput(e);
  });
  $('step-body').addEventListener('input', e=>{
    // Leave the IME candidate text and active input untouched until committed.
    if(composing || e.isComposing)return;
    recordInput(e);
  });
  $('registration-form').addEventListener('keydown',e=>{
    // Some IMEs report keyCode 229 while committing with Enter.
    // Do not prevent the candidate-selection default action itself.
    if(e.isComposing || e.keyCode===229)compositionEndedAt=performance.now();
  });
  $('step-body').addEventListener('click',e=>{

    const button=e.target.closest('[data-edit]'); if(!button||busy||pendingPayload)return;
    current=button.dataset.edit;render();
  });
  $('error-summary').addEventListener('click',e=>{
    const link=e.target.closest('[data-error-id]');if(!link)return;e.preventDefault();
    if(current!==link.dataset.errorStep){current=link.dataset.errorStep;render(false);}
    const target=$(link.dataset.errorId);if(target)target.focus();
  });
  $('next').addEventListener('click',()=>{
    if(composing)return;
    if(current==='person'){
      const value=birthText($('birth_details').value,answers.birth_calendar);
      if(value===''){showErrors([{id:'birth_details',step:'person',message:'請填寫出生日期。'}]);return;}
      if(value===null){showErrors([{id:'birth_details',step:'person',message:'請確認出生日期，月和日各填兩碼，例如 800512 或 19910512。'}]);return;}
      $('birth_details').value=value;
      answers.birth_details=[value,$('hour-picker').value].filter(Boolean).join(' ');
    }
    answers=Q.clean(answers);const errors=Q.errors(answers,current);if(errors.length){showErrors(errors);return;}
    if(!responseId) responseId=newId();
    const list=activeSteps();current=list[list.findIndex(s=>s.id===current)+1].id;render();
  });
  $('back').addEventListener('click',()=>{
    answers=Q.clean(answers);const list=activeSteps();current=list[list.findIndex(s=>s.id===current)-1].id;render();
  });
  function releasePending() { pendingPayload=null;$('form-controls').disabled=false; }
  function finish(receipt) {
    finished=true;dirty=false;busy=false;releasePending();answers=Q.clean({});
    $('registration-form').hidden=true;$('step-body').replaceChildren();$('website').value='';$('step-heading').hidden=true;$('error-summary').hidden=true;$('submission-state').replaceChildren();$('privacy-footnote').hidden=true;
    $('step-count').textContent='報名資料已收到';$('progress-text').textContent='100%';$('progress').value=100;
    $('step-list').innerHTML='<li><span class="number">✓</span>已送出，待宮方核款</li>';
    $('success').hidden=false;$('success').innerHTML='<div class="success-icon" aria-hidden="true">✓</div><p class="eyebrow">REGISTRATION RECEIVED</p><h2 id="success-title" tabindex="-1">已收到您的報名</h2><p>感謝您的參與。您的資料已成功送達宮方，款項將由宮方人工核對。</p><div class="info-box"><h3>請保留報名編號</h3><p class="receipt-id">'+safe(receipt.response_id)+'</p><p>結緣金：<strong>'+money(receipt.expected_amount)+'</strong><br>核款狀態：待核款</p></div><p>尚未匯款者，請匯至 '+safe(config.bankName)+'（'+safe(config.bankCode)+'），帳號 '+safe(config.bankAccount)+(config.accountName?'，戶名 '+safe(config.accountName):'')+'。</p><p>已匯款者請回報繳費證明及報名編號。若填寫的帳號後五碼與實際付款帳號不同，請一併告知。</p><a class="button secondary" href="'+safe(config.facebookUrl)+'" target="_blank" rel="noopener noreferrer">前往宮方 FB 粉絲團 ↗</a><p class="hint">沒有 FB：'+safe(config.contactText)+'</p><button id="start-new" class="edit" type="button">為另一位祈福人報名</button>';
    if(receipt.payment_due_at){
      const notice=document.createElement('p');
      notice.textContent=receipt.event_name+'｜請於台灣時間 '+receipt.payment_due_at.slice(0,19).replace('T',' ')+' 前完成繳費。';
      $('success').querySelector('.info-box').appendChild(notice);
    }
    addCopy($('success').querySelector('.info-box + p'));
    $('success-title').focus();
    $('start-new').addEventListener('click',()=>{responseId='';finished=false;current='intro';$('success').hidden=true;$('registration-form').hidden=false;$('step-heading').hidden=false;$('privacy-footnote').hidden=false;render();});
  }
  async function send() {
    if(busy)return;busy=true;$('form-controls').disabled=true;
    $('submission-state').innerHTML='<span class="spinner" aria-hidden="true"></span>正在送出，請稍候，請勿關閉此頁。';
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),30000);
    try {
      const res=await fetch(config.apiUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(pendingPayload),redirect:'follow',credentials:'omit',signal:controller.signal});
      if(!res.ok)throw new Error('transport');
      const data=await res.json();
      if(data && data.success===true && data.response_id===pendingPayload.response_id && data.expected_amount===Q.amount(pendingPayload) && data.payment_status==='pending') {finish(data);return;}
      if(data?.code==='WINDOW_CLOSED'){
        busy=false;releasePending();schedule=null;current='services';render();
        $('schedule-note').textContent='所選項目已截止或暫停，這次未送出。請重新確認項目。';return;
      }
      const known=['VALIDATION','CLOSED','BUSY','RATE_LIMIT','SCHEMA_MISMATCH','ID_CONFLICT','SERVER_CONFIG','PAYLOAD_TOO_LARGE'];
      if(data && data.success===false && known.includes(data.code)) {
        const code=data.code;
        busy=false;
        if(code==='VALIDATION') {
          releasePending();$('submission-state').textContent='資料未通過後端驗證，請依提示修正。';
          const valid=Array.isArray(data.fields)?data.fields.filter(e=>Q.fields.some(f=>f.id===e.id&&f.step===e.step)&&typeof e.message==='string'):[];
          if(valid.length)showErrors(valid);
        } else if(code==='ID_CONFLICT') {
          // Never overwrite an existing response or silently create another ID.
          $('submission-state').textContent='此報名編號已有不同內容，為避免重複收件，請保留此頁並聯絡宮方。報名編號：'+responseId;
        } else {
          const messages={CLOSED:'目前暫停收件，請稍後再試。',BUSY:'目前報名人數較多，請稍後重試。',RATE_LIMIT:'目前已達收件保護上限，請稍後或聯絡宮方。',SCHEMA_MISMATCH:'網站版本或資料欄位需更新，請聯絡宮方。',SERVER_CONFIG:'收件設定尚未完成，請聯絡宮方。',PAYLOAD_TOO_LARGE:'資料內容過長，請聯絡宮方。'};
          retryMessage(messages[code]);
        }
        return;
      }
      throw new Error('uncertain');
    } catch(_) {
      busy=false;retryMessage('尚未取得收件確認，可能已寫入但回覆中斷。答案仍保留在本頁；請按「重試確認」，系統會用同一報名編號核對，避免重複寫入。請勿重新整理。');
    } finally {clearTimeout(timer);busy=false;}
  }
  function retryMessage(message) {
    $('submission-state').innerHTML='<p>'+safe(message)+'</p><p>報名編號：<span class="receipt-id">'+safe(responseId)+'</span></p><button class="button secondary" id="retry" type="button">重試確認</button>';
    $('retry').addEventListener('click',send);$('retry').focus();
  }
  $('registration-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||pendingPayload||finished||composing||performance.now()-compositionEndedAt<250)return;
    if(current!=='review') {$('next').click();return;}
    answers=Q.clean(answers);const errors=Q.errors(answers);if(errors.length){showErrors(errors);return;}
    if(!configured()) {$('submission-state').textContent='尚未開放正式收件，您的資料尚未送出。';return;}
    responseId=responseId||newId();pendingPayload=Object.freeze({...answers,fb_nickname:answers.fb_nickname||'無',response_id:responseId,schema_version:Q.VERSION,consent_version:Q.CONSENT_VERSION,website:$('website').value});send();
  });
  window.addEventListener('beforeunload',e=>{if(dirty&&!finished){e.preventDefault();e.returnValue='';}});
  $('setup-notice').hidden=!!configured();
  if(!/^https:\/\/www\.facebook\.com\//.test(config.facebookUrl))throw new Error('Invalid public contact URL');
  $('facebook-link').href=config.facebookUrl;
  render(false);
})();
