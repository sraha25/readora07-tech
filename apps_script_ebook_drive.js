// Add inside doPost(e) in WebApp.gs (right next to sendAccountDeletedEmail):
//   if (a === 'uploadEbookImage') return handleUploadEbookImage_(d);
//   if (a === 'deleteEbookImage') return handleDeleteEbookImage_(d);

function verifyAdminForEbook_(data) {
  const tok = String((data && data.token) || '').trim();
  if (!tok) return false;
  try {
    const checkOut = authPost_({
      postData: { contents: JSON.stringify({ action: 'adminListCatalogOptions', token: tok }) }
    });
    const checkData = JSON.parse(checkOut.getContent() || '{}');
    return !!(checkData && (checkData.success || checkData.ok));
  } catch (err) {
    return false;
  }
}

function getEbookImagesFolder_() {
  const name = 'Readora Ebooks Images';
  const it = DriveApp.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(name);
}

function handleUploadEbookImage_(data) {
  try {
    if (!verifyAdminForEbook_(data)) {
      return json_({ ok: false, success: false, message: 'Admin access required.' });
    }
    const base64 = String(data.imageBase64 || '').trim();
    if (!base64) {
      return json_({ ok: false, success: false, message: 'Missing image data.' });
    }
    const mime = String(data.imageMime || 'image/webp').trim();
    const safeName = String(data.imageName || ('ebook-' + Date.now() + '.webp'))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80);
    const bytes = Utilities.base64Decode(base64);
    const blob = Utilities.newBlob(bytes, mime, safeName);
    const folder = getEbookImagesFolder_();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const fileId = file.getId();
    const imageUrl = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w800';
    return json_({ ok: true, success: true, fileId: fileId, imageUrl: imageUrl });
  } catch (err) {
    return json_({ ok: false, success: false, message: String(err.message || err) });
  }
}

function handleDeleteEbookImage_(data) {
  try {
    if (!verifyAdminForEbook_(data)) {
      return json_({ ok: false, success: false, message: 'Admin access required.' });
    }
    const fileId = String(data.fileId || '').trim();
    if (!fileId) {
      return json_({ ok: true, success: true, message: 'No fileId provided.' });
    }
    try {
      DriveApp.getFileById(fileId).setTrashed(true);
    } catch (ignored) {}
    return json_({ ok: true, success: true, message: 'Drive image deleted.' });
  } catch (err) {
    return json_({ ok: false, success: false, message: String(err.message || err) });
  }
}
