# MD3 Tetris — Монеты

Тетрис в стиле Material Design 3 с системой монет, магазином и сенсорным управлением. Работает как PWA (устанавливается на Android) и может быть собран как APK через Capacitor.

## Запуск в браузере
```bash
npx serve .
```
Откройте http://localhost:3000 в браузере или на телефоне.

## Установка на Android (PWA)
1. Откройте сайт в Chrome на Android.
2. Меню → «Установить приложение» / «Добавить на главный экран».

## Сборка APK (Capacitor)
Требуется Android Studio и JDK 17.
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init md3-tetris com.example.md3tetris --web-dir .
npx cap add android
npx cap sync
npx cap open android
```
В Android Studio: Build → Build APK.

## Управление
- Клавиатура: стрелки, пробел — сброс, C — удержать, P — пауза.
- Сенсор: свайпы и экранные кнопки.

## Монеты
За очки и линии начисляются монеты. Тратьте их в магазине на темы, скины и бонусы, а также на продолжение игры после проигрыша.
