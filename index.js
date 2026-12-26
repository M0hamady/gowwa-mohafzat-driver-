import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);

// ويب بس: سيرفس ووركر شبكة-أولًا عشان التحديث يوصل على طول
// والتطبيق ينزل على شاشة الموبايل باسمه.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
