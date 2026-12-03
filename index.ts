import { registerRootComponent } from 'expo';

import App from './App';
import SocialBetaApp from './src/components/SocialBetaApp';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(process.env.EXPO_PUBLIC_SOCIAL_BETA === 'true' ? SocialBetaApp : App);
