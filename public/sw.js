// Shows an alert when the server says that something new came in. The message is empty, so there is nothing
// in it about anybody. Nothing is kept here for use without a connection.
addEventListener('push', (e) => e.waitUntil(registration.showNotification('Something new came in', { body: 'Open the app to see it.', tag: 'new', renotify: true, icon: '/icon-192.png' })));
addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(async (open) => {
    const page = open.find((x) => !new URL(x.url).pathname.startsWith('/f/'));
    if (page) await page.focus(); else await clients.openWindow('/#/inbox');
  }));
});
