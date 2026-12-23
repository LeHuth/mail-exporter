'use strict';
function call(target, method, ...args) {
  return new Promise((resolve, reject) => {
    if (typeof target[method] !== 'function') return reject(new Error(method+' fehlt in dieser Outlook-Version.'));
    target[method](...args, result => {
      if (result.status === 'succeeded') resolve(result.value);
      else reject(new Error(method+' fehlgeschlagen ('+(result.error?.code || 'unbekannt')+').'));
    });
  });
}
function decode(encoded) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function unsupported() {
  el('count').textContent='Outlook erforderlich';
  statusText('Im Outlook-Add-in öffnen. Für die Mehrfachauswahl ist Mailbox 1.15 erforderlich.');
}

let mailbox;
window.exportHost = {
  selection: () => call(mailbox,'getSelectedItemsAsync'),
  async load(id) {
    const item = await call(mailbox,'loadItemByIdAsync',id);
    return {
      get subject(){return item.subject},
      get from(){return item.from},
      get sender(){return item.sender},
      get dateTimeCreated(){return item.dateTimeCreated},
      get attachments(){return item.attachments},
      async raw(){return decode(await call(item,'getAsFileAsync'))},
      async readFile(part){
        const result = await call(item,'getAttachmentContentAsync',part);
        return String(result.format).toLowerCase() === 'base64' ? decode(result.content) : null;
      },
      release:()=>call(item,'unloadAsync')
    };
  },
  start(onChange) {
    if (!window.Office) return unsupported();
    Office.onReady(host => {
      if (host.host !== Office.HostType.Outlook || !Office.context.requirements.isSetSupported('Mailbox','1.15')) return unsupported();
      mailbox = Office.context.mailbox;
      mailbox.addHandlerAsync(Office.EventType.SelectedItemsChanged,onChange,()=>{});
      onChange();
    });
  }
};
