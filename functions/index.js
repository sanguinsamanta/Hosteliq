const functions = require("firebase-functions");

exports.test = functions.https.onCall(() => {
  return { ok: true };
});
