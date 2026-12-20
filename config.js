/* 此檔公開可見。只放可公開的收款資訊與 Web App URL，勿放任何密鑰。 */
window.SiteConfig = Object.freeze({
  apiUrl: 'https://script.google.com/macros/s/AKfycbyAa7GBnds4n1-iKodHu1kYosK-xHZ70a6SjHnpl3IhPfUxUDmxWirAzBYaqb0Qegx4/exec', // https://script.google.com/macros/s/部署ID/exec
  acceptingResponses: true, // 確認隱私說明、收款資訊及真實串接測試後改為 true
  bankName: '臺灣銀行',
  bankCode: '004',
  bankAccount: '031001025112',
  accountName: '雲林縣九老爺代天宮功德會鄭景隆',
  retentionNotice: '目前不設定固定保存期限，報名資料持續由宮方保管，系統不會自動刪除。資料僅供已告知的祈福服務、寄送、聯絡與核款用途；您可聯絡宮方提出查詢、更正或刪除請求，由宮方依法處理。',
  contactText: '斗六九老爺代天宮官方 Facebook（目前唯一線上聯絡管道；無 FB 帳號仍可報名，但可能無法使用私訊功能）。',
  facebookUrl: 'https://www.facebook.com/JLYDTG1612'
});
