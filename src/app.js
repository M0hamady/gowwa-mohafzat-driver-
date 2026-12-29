// هيكل التطبيق: بروفايدر الكونتكست، هيدر مميز ثابت، صفحة
// مستقلة بروتها، فوتر نافيجيشن، شيت خطوات، وتوستات. كله React
// Native ويشتغل ويب (React Native Web) ونفس المصدر ينفع موبايل.
import React from 'react';
import {
  ActivityIndicator, I18nManager, KeyboardAvoidingView, Platform,
  ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { C } from './theme';
import { DriverProvider, useDriver } from './context';
import {
  ErrorState, FooterNav, Header, SheetHost, ToastStack,
} from './components';
import { PAGES } from './pages';

try { I18nManager.allowRTL(true); } catch { /* ويب */ }

function Shell() {
  const ctx = useDriver();
  const { width } = useWindowDimensions();
  const Page = PAGES[ctx.route] || PAGES.trip;
  const showFooter = ctx.session && ctx.route !== 'login' && ctx.route !== 'pick';

  if (!ctx.ready) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={C.yel} size="large" />
        <Text style={styles.bootText}>جوّه كابتن محافظات — بنفتح رحلتك…</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.content, {
            width: Math.min(760, width),
            paddingBottom: showFooter ? 124 : 36,
          }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Header />
          {ctx.bootError && ctx.session && !ctx.trip ? (
            <ErrorState message={ctx.bootError} onRetry={ctx.boot} />
          ) : null}
          <Page />
        </ScrollView>
      </KeyboardAvoidingView>
      <FooterNav />
      <ToastStack />
      <SheetHost />
    </View>
  );
}

export default function App() {
  return (
    <DriverProvider>
      <Shell />
    </DriverProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  bootText: { color: C.mut, fontWeight: '800', fontSize: 15 },
  content: { alignSelf: 'center', padding: 12 },
});
