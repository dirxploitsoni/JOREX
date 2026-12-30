// index.js
import { AppRegistry } from 'react-native';
import App from './src/App.jsx';
import { name as appName } from './package.json';

AppRegistry.registerComponent(appName || 'ChatApp', () => App);
AppRegistry.runApplication(appName || 'ChatApp', {
  rootTag: document.getElementById('root')
});
