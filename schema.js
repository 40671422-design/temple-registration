/* 前後端共用規則。修改後執行 node tools/sync-schema.cjs。 */
var Questionnaire = (function () {
  'use strict';
  var VERSION = '1.0.0';
  var CONSENT_VERSION = '2026-09-05-v1';
  var fields = [
    {id:'consent', step:'intro', label:'同意資料使用說明', type:'boolean', required:true},
    {id:'service_relationship', step:'services', label:'良緣祈願', type:'boolean'},
    {id:'service_wealth', step:'services', label:'消災植福補財庫', type:'boolean'},
    {id:'full_name', step:'person', label:'姓名', max:80, required:true},
    {id:'gender', step:'person', label:'性別', required:true, options:{male:'男',female:'女'}},
    {id:'birth_calendar', step:'person', label:'生辰曆別', required:true, options:{lunar:'農曆',solar:'國曆'}},
    {id:'birth_details', step:'person', label:'出生年、月、日、時', max:120, required:true},
    {id:'residential_address', step:'person', label:'住址', max:200, required:true},
    {id:'relationship_goal', step:'prayer', label:'求何良緣', when:'relationship', options:{marriage:'求姻緣',career:'求事業桃花',friendship:'好人緣',other:'其他'}},
    {id:'relationship_goal_other', step:'prayer', label:'其他良緣說明', max:200, when:'goal_other'},
    {id:'talisman_status', step:'prayer', label:'敕安符令', when:'relationship', options:{first_time:'第一次報名（需附贈符令）',existing:'非第一次報名（已有符令）',replacement:'非第一次報名（但符令破損／丟失）'}},
    {id:'phone', step:'contact', label:'連絡電話', max:30, required:true},
    {id:'fb_nickname', step:'contact', label:'FB 暱稱', max:100, required:true},
    {id:'mailing_same_as_home', step:'contact', label:'收件／通訊地址', required:true, options:{yes:'與住址相同',no:'使用其他地址'}},
    {id:'mailing_address', step:'contact', label:'其他收件／通訊地址', max:200, when:'different_address'},
    {id:'transfer_last5', step:'payment', label:'匯款帳號後五碼', max:5, required:true},
    {id:'referral_source', step:'payment', label:'您如何得知本網站？', required:true, options:{facebook:'本宮粉絲團',group:'解籤閣社團',friends:'親朋好友',social:'社群軟體',other:'其他'}},
    {id:'referral_other', step:'payment', label:'其他得知管道', max:150, when:'referral_other'},
    {id:'comment', step:'payment', label:'備註或回饋意見', max:1000}
  ];
  function applicable(f, a) {
    if (f.when === 'relationship') return a.service_relationship === true;
    if (f.when === 'goal_other') return a.service_relationship === true && a.relationship_goal === 'other';
    if (f.when === 'different_address') return a.mailing_same_as_home === 'no';
    if (f.when === 'referral_other') return a.referral_source === 'other';
    return true;
  }
  function clean(a) {
    var result = {};
    fields.forEach(function(f) {
      var value = a[f.id];
      result[f.id] = f.type === 'boolean' ? value === true : (typeof value === 'string' ? value.trim() : '');
    });
    fields.forEach(function(f) { if (!applicable(f,result)) result[f.id]=''; });
    return result;
  }
  function errors(a, step) {
    var out = [];
    fields.forEach(function(f) {
      if ((step && f.step !== step) || !applicable(f,a)) return;
      var v=a[f.id];
      if ((f.required || f.when) && (v === '' || v === undefined || (f.type==='boolean' && v!==true))) {
        out.push({id:f.id,step:f.step,message:f.label+'：請完成此欄位。'}); return;
      }
      if (f.type === 'boolean') {
        if (typeof v !== 'boolean') out.push({id:f.id,step:f.step,message:f.label+'：格式不正確。'});
        return;
      }
      if (typeof v !== 'string') { out.push({id:f.id,step:f.step,message:f.label+'：必須是文字。'}); return; }
      if (f.max && v.length>f.max) out.push({id:f.id,step:f.step,message:f.label+'：最多 '+f.max+' 字。'});
      if (f.options && v && !Object.prototype.hasOwnProperty.call(f.options,v)) out.push({id:f.id,step:f.step,message:f.label+'：請選擇有效選項。'});
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) out.push({id:f.id,step:f.step,message:f.label+'：含有不支援的控制字元。'});
      if (f.id==='phone' && v && (!/^[+0-9()\s#-]+$/.test(v) || v.replace(/\D/g,'').length<6 || v.replace(/\D/g,'').length>20)) out.push({id:f.id,step:f.step,message:'連絡電話：請填寫有效電話，可含國碼、空格、括號或分機 #。'});
      if (f.id==='transfer_last5' && v && !/^\d{5}$/.test(v)) out.push({id:f.id,step:f.step,message:'匯款帳號後五碼：請輸入恰好 5 位數字，包含開頭的 0。'});
    });
    if ((!step || step==='services') && a.service_relationship!==true && a.service_wealth!==true) out.push({id:'service_relationship',step:'services',message:'請至少選擇一項祈福服務。'});
    return out;
  }
  function amount(a) { return (a.service_relationship===true ? 300:0)+(a.service_wealth===true ? 300:0); }
  return {VERSION:VERSION,CONSENT_VERSION:CONSENT_VERSION,fields:fields,applicable:applicable,clean:clean,errors:errors,amount:amount};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Questionnaire;
