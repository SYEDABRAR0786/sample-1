import api from './api';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Register Service Worker and subscribe cadet to native Web Push Notifications
 */
export async function subscribeToPushNotifications() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.warn('Web Push Notifications are not supported in this browser.');
    return;
  }

  try {
    // 1. Register Service Worker
    const registration = await navigator.serviceWorker.register('/sw.js');
    console.log('Service Worker registered successfully with scope:', registration.scope);

    // 2. Request Notification Permission if default
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      console.log('Notification permission was denied or ignored.');
      return;
    }

    // 3. Get public VAPID key from backend
    const { publicKey } = await api.get('/notifications/vapid-public-key');
    if (!publicKey) {
      throw new Error('VAPID public key not received from backend.');
    }

    // 4. Check for existing subscription
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      // 5. Subscribe user
      const convertedKey = urlBase64ToUint8Array(publicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey
      });
      console.log('Created new Push subscription.');
    }

    // 6. Send subscription to backend
    await api.post('/notifications/subscribe', { subscription });
    console.log('Successfully registered Push subscription with backend.');
  } catch (error) {
    console.error('Error during Push Notification subscription setup:', error);
  }
}
