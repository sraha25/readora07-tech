// Add this inside your Google Apps Script doPost(e) action handler (after verifying admin token)

if (action === 'sendAccountDeletedEmail') {
  // Verify the caller is a valid admin session
  if (!isAdminToken_(data.token)) { // <-- use your existing admin token check helper
    return jsonOut_({ ok: false, message: 'Admin access required.' });
  }
  const toEmail = String(data.email || '').trim().toLowerCase();
  if (!toEmail || toEmail.indexOf('@') === -1) {
    return jsonOut_({ ok: false, message: 'Invalid seller email.' });
  }
  const name = String(data.shopName || data.sellerName || 'Seller').trim();
  const deletedCount = Number(data.deletedBooksCount || 0);
  const subject = 'Your Readora Seller Account Has Been Deleted';
  const bodyText =
    'Hello ' + name + ',\n\n' +
    'As per your request, your Readora seller account (' + toEmail + ') has been permanently deleted.\n' +
    'All ' + deletedCount + ' book listing(s) associated with your account have also been removed from our database.\n\n' +
    'If you have any questions or wish to rejoin Readora in the future, feel free to contact us at readora07@gmail.com.\n\n' +
    'Thank you for being with Readora!\n' +
    '— Team Readora';

  MailApp.sendEmail({
    to: toEmail,
    subject: subject,
    body: bodyText,
    name: 'Readora Bookstore'
  });

  return jsonOut_({ ok: true, success: true, message: 'Confirmation email sent to ' + toEmail });
}