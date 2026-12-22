// Standalone Apps Script, private. Set SHEET_ID and BOT_TOKEN in Script Properties.
// Run poll from a one-minute trigger. Never bind this code to the shared sheet.
function poll() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(500)) return;
  try {
    const props=PropertiesService.getScriptProperties();
    const token=props.getProperty('BOT_TOKEN');
    if (!token) throw Error('Missing configuration');
    function api(method,body) {
      const r=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'post',contentType:'application/json',payload:JSON.stringify(body),muteHttpExceptions:true});
      const data=JSON.parse(r.getContentText());
      if(!data.ok) throw Error('Telegram request failed');
      return data.result;
    }
    const updates=api('getUpdates',{offset:Number(props.getProperty('offset')||0),limit:10,allowed_updates:['message']});
    for(const u of updates) {
      const m=u.message;
      if(m && m.chat.type==='private' && !m.from.is_bot) {
        const email=(m.text||'').trim();
        const key="seen_"+m.chat.id;
        const notice='Это тест. Адрес будет виден всем, у кого есть ссылка на таблицу. Отправьте только вымышленный email, например demo@example.com. Для согласия отправьте адрес после этого сообщения.';
        let text=notice;
        if(!props.getProperty(key)||email==='/start') {
          api('sendMessage',{chat_id:m.chat.id,text});
          props.setProperty(key,String(Date.now()));
        } else {
          if(email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/[\x00-\x1f]/.test(email)) {
            const sheet=SpreadsheetApp.openById(props.getProperty('SHEET_ID')).getSheetByName('Задача 2');
            if(Number(props.getProperty('written'))!==u.update_id){
              sheet.getRange(sheet.getLastRow()+1,1).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(email).build());
              SpreadsheetApp.flush();
              props.setProperty('written',String(u.update_id));
            }
            text='Адрес записан на лист «Задача 2».';
          } else text='Проверьте формат. '+notice;
          api('sendMessage',{chat_id:m.chat.id,text});
        }
      }
      props.setProperty('offset',String(u.update_id+1));
    }
  } finally {lock.releaseLock()}
}
