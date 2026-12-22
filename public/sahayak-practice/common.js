// Practice pages for the live demo. Each page tells the demo what really happened, so the result shown never relies on what the agent claims.
function report(event, data) {
  try { parent.postMessage({ type: 'sahayak-event', event, data }, location.origin); } catch (e) {}
  return Promise.resolve();
}
function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
