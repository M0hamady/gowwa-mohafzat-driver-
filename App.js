import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DriverApp from './src/app';

export default function App() {
  return (
    <SafeAreaProvider>
      <DriverApp />
    </SafeAreaProvider>
  );
}
