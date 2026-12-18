# Prumo no iPhone

App nativo (Expo) que abre https://sejaprumo.com numa WebView. O app web continua na raiz; esta pasta é separada e tem o próprio package.json.

Instalar no iPhone conectado (versão Release, não precisa do Metro):

    cd mobile
    npm install
    npx expo prebuild --platform ios
    npx expo run:ios --device --configuration Release

A pasta ios/ é gerada pelo prebuild e não vai para o git.
