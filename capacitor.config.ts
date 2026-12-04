import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.arkturis.bp83",
  appName: "BP-83",
  webDir: "dist",
  backgroundColor: "#0f6b74",
  android: { allowMixedContent: false, captureInput: false, webContentsDebuggingEnabled: false },
  ios: { contentInset: "never" },
  plugins: {
    SplashScreen: { launchShowDuration: 600, backgroundColor: "#0f6b74", showSpinner: false },
  },
};
export default config;
