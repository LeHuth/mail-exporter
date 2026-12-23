'use strict';
function safeName(value) {
  let name = String(value || '').normalize('NFC')
    .replace(/[\x00-\x1f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g,'_')
    .replace(/^[. ]+|[. ]+$/g,'') || 'Unbenannt';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = '_'+name;
  return name;
}
function category(name) {
  const ext = name.split('.').pop().toLowerCase();
  if (['pdf','xml'].includes(ext)) return ext;
  return /^(jpe?g|gif|bmp|tiff?|png|webp|heic|avif|svg)$/.test(ext) ? 'images' : 'other';
}
function groupPath(item, mode) {
  if (mode === 'sender') return safeName(item.from?.emailAddress || item.sender?.emailAddress).slice(0,55).trimEnd()+'/';
  if (mode === 'date') {
    const d = new Date(item.dateTimeCreated);
    return (isNaN(d) ? 'Unbekannt' : d.toLocaleDateString('sv-SE'))+'/';
  }
  return '';
}
function makeCollector() {
  const files = Object.create(null), names = new Set(), hashes = new Set(), notes = [];
  let size = 0, duplicates = 0, count = 0;
  function add(path, name, bytes) {
    size += bytes.length;
    if (size > 100*1024*1024) throw Error('Über 100 MiB. Bitte kleinere Gruppen auswählen.');
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 ? name.slice(dot) : '';
    if (ext.length > 24) throw Error('Ungewöhnlich lange Dateiendung. Bitte Auswahl prüfen.');
    const base = (dot > 0 ? name.slice(0,dot) : name).slice(0,95);
    let key = path+base+ext, i = 1;
    while (names.has(key.toLowerCase())) key = path+base+' ('+(++i)+')'+ext;
    names.add(key.toLowerCase());
    files[key] = bytes;
    count++;
  }
  async function collect(item, number) {
    const label = number+' · '+(item.subject || 'Ohne Betreff');
    let matches = 0;
    for (const a of item.attachments || []) {
      const name = safeName(a.name);
      const type = category(name);
      if (type === 'images' && a.isInline && el('inline').checked) continue;
      if (String(a.attachmentType).toLowerCase() !== 'file') {
        notes.push(label+' – kein Dateianhang: '+name);
        continue;
      }
      if (!el(type).checked) continue;
      const bytes = await item.readFile(a.id);
      if (!bytes) {
        notes.push(label+' – nicht eingebettet: '+name);
        continue;
      }
      matches++;
      if (el('dedup').checked) {
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).join(',');
        if (hashes.has(hash)) {
          duplicates++;
          notes.push(label+' – Duplikat: '+name);
          continue;
        }
        hashes.add(hash);
      }
      add(groupPath(item,el('group').value),name,bytes);
    }
    if (!matches) notes.push(label+' – keine passenden Dateien');
  }
  return {files,add,collect,notes,get count(){return count},get duplicates(){return duplicates}};
}
