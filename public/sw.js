// Shows an alert when the server says that something new came in. The message is empty, so there is nothing
// in it about anybody. Nothing is kept here for use without a connection.
// Each alert has its own name: a Mac shows no banner for one that only takes the place of an older one. The
// older ones go away afterwards, so there is never a pile.
addEventListener('install', () => skipWaiting());
addEventListener('push', (e) => e.waitUntil((async () => {
  const old = await registration.getNotifications();
  await registration.showNotification('Something new came in', { body: 'Open the app to see it.', tag: `new-${Date.now()}`, icon: '/icon-192.png' });
  for (const x of old) x.close();
})()));
addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(async (open) => {
    const page = open.find((x) => !new URL(x.url).pathname.startsWith('/f/'));
    if (page) await page.focus(); else await clients.openWindow('/#/inbox');
  }));
});
