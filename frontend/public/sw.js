self.addEventListener('push', function(event) {
  let data = { title: 'NCC Notice Alert', body: 'A new circular has been posted.' };
  
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: 'NCC Notice Alert', body: event.data.text() };
    }
  }

  const options = {
    body: data.body,
    icon: '/ncc-logo.png',
    badge: '/ncc-logo.png',
    tag: data.tag || 'ncc-notice-alert',
    data: data.data || {},
    vibrate: [200, 100, 200],
    actions: [
      { action: 'view', title: 'Open Notice Board' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  
  // URL to redirect (e.g. /dashboard or specific dashboard tab)
  const redirectUrl = '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(windowClients) {
      // If we already have a window open, focus it
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          if ('navigate' in client) {
            client.navigate(redirectUrl);
          }
          return;
        }
      }
      
      // If no window is open, open a new one
      if (clients.openWindow) {
        return clients.openWindow(redirectUrl);
      }
    })
  );
});
