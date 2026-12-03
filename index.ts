import { registerRootComponent } from 'expo';

import App from './App';
import SocialBetaApp from './src/components/SocialBetaApp';
import GiftPreview from './src/components/GiftPreview';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(process.env.EXPO_PUBLIC_ASPEKT_GIFT_PREVIEW === 'true'
  ? GiftPreview
  : process.env.EXPO_PUBLIC_SOCIAL_BETA === 'true' ? SocialBetaApp : App);
