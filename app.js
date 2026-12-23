'use strict';
const el = id => document.getElementById(id);
const run = el('run'), save = el('save'), refresh = el('refresh'), bar = el('bar');
const statusText = text => { el('info').textContent = text; };
const host = window.exportHost;
let selection = [], busy = false, changed = false;
function clearDownload() {
  el('report').hidden = true;
  el('notes').replaceChildren();
  if (save.href) URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  save.hidden = true;
  run.hidden = false;
}
async function readSelection() {
  if (busy) { changed = true; return; }
  busy = true;
  changed = false;
  clearDownload();
  run.disabled = refresh.disabled = true;
  bar.hidden = true;
  try {
    selection = await host.selection();
    if (changed) throw Error('Auswahl geändert. Bitte aktualisieren.');
    const n = selection.length;
    el('count').textContent = n === 1 ? '1 Nachricht' : n+' Nachrichten';
    if (!n || n > 100) throw Error('Bitte 1 bis 100 Nachrichten in einem Ordner auswählen.');
    statusText('Bitte die Auswahl während des Exports beibehalten.');
    run.disabled = false;
  } catch (e) {
    el('count').textContent = 'Auswahl prüfen';
    statusText(e.message);
  } finally { busy = refresh.disabled = false; }
}
el('options').onchange = () => {
  el('filters').hidden = !el('attachments').checked;
  readSelection();
};
run.onclick = async () => {
  if (busy) return;
  busy = refresh.disabled = run.disabled = true;
  bar.hidden = false;
  bar.max = selection.length;
  bar.value = 0;
  const attachments = el('attachments').checked;
  const output = makeCollector();
  el('options').disabled = true;
  try {
    if (attachments && !document.querySelector('.grid input:checked')) throw Error('Bitte einen Dateityp auswählen.');
    const current = await host.selection();
    if (current.length !== selection.length || current.some((m,i)=>m.itemId !== selection[i].itemId))
      throw Error('Auswahl geändert. Bitte aktualisieren.');
    for (const [i,mail] of selection.entries()) {
      if (changed) throw Error('Auswahl geändert. Bitte aktualisieren.');
      statusText('Verarbeite Nachricht '+(i+1)+' von '+selection.length+' …');
      const item = await host.load(mail.itemId,attachments);
      try {
        if (attachments) await output.collect(item,i+1);
        else {
          const bytes = await item.raw();
          if (!bytes.length) throw Error('Leere Nachricht erhalten.');
          output.add('','Nachricht-'+String(i+1).padStart(3,'0')+'.eml',bytes);
        }
      } finally { await item.release(); }
      bar.value = i+1;
    }
    if (changed) throw Error('Auswahl geändert. Bitte aktualisieren.');
    if (output.notes.length) {
      el('summary').textContent = output.notes.length+' Hinweise zu übersprungenen Dateien und Nachrichten';
      for (const note of output.notes) {
        const li = document.createElement('li');
        li.textContent = note;
        el('notes').append(li);
      }
      el('report').hidden = false;
    }
    if (!output.count) {
      statusText('Keine passenden Dateien. Bitte Filter oder Auswahl ändern.');
      return;
    }
    const zip = fflate.zipSync(output.files,{level:0});
    save.href = URL.createObjectURL(new Blob([zip],{type:'application/zip'}));
    save.download = (attachments ? 'Anhaenge-' : 'EML-')+new Date().toISOString().replace(/[:.]/g,'-')+'.zip';
    save.hidden = false;
    run.hidden = true;
    statusText(attachments ? output.count+' Dateien aus '+selection.length+' Nachrichten. '+output.duplicates+' Duplikate übersprungen.' : selection.length+' von '+selection.length+' im ZIP bereit. Nach dem Download die Anzahl prüfen.');
  } catch (e) {
    statusText('Kein ZIP erstellt. '+bar.value+' von '+selection.length+' verarbeitet. '+e.message);
  } finally { el('options').disabled = busy = refresh.disabled = false; }
};
refresh.onclick = readSelection;
window.addEventListener('pagehide',clearDownload);
if (host.save) save.onclick = async event => {
  event.preventDefault();
  try { await host.save(save.href,save.download); }
  catch { statusText('Download abgebrochen oder fehlgeschlagen. Bitte erneut versuchen.'); }
};
host.start(() => {
  refresh.hidden = false;
  readSelection();
});
