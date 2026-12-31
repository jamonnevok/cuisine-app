import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyA_PPuRyghDZoXaX-PBCmmV96F4EYr-oaM',
  authDomain: 'cuisine-app-944fa.firebaseapp.com',
  projectId: 'cuisine-app-944fa',
  storageBucket: 'cuisine-app-944fa.firebasestorage.app',
  messagingSenderId: '25748513534',
  appId: '1:25748513534:web:09532d280318d065fbbbaf'
});

export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
