const plugin = require('tailwindcss/plugin');

const {light, colorNames, toRgbChannels, radius} = require('./src/design/tokens');

/**
 * 색 이름 -> CSS 변수 참조.
 * <alpha-value> 를 남겨 두면 bg-surface/50 같은 투명도 문법도 그대로 쓸 수 있다.
 */
const semanticColors = Object.fromEntries(
  colorNames.map(name => [name, `rgb(var(--color-${name}) / <alpha-value>)`]),
);

const toCssVariables = palette =>
  Object.fromEntries(colorNames.map(name => [`--color-${name}`, toRgbChannels(palette[name])]));

/**
 * 앱 버전(tailwind.config.js)과 같은 구조다.
 *
 * 다른 점은 딱 하나 —— 다크 팔레트를 여기서 심지 않는다. 앱은 테마가 둘뿐이라
 * .dark:root 에 박아 두면 됐지만, 웹에서는 ThemeProvider 가 실행 중에
 * CSS 변수를 통째로 갈아끼운다(테마 2종 x 밝기 2종 = 4가지).
 * 여기서는 자바스크립트가 돌기 전의 기본값만 둔다.
 */
module.exports = {
  content: ['./src/**/*.{ts,tsx}', './app/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: semanticColors,
      borderRadius: {
        card: `${radius.lg}px`,
        art: `${radius.xl}px`,
      },
    },
  },
  plugins: [
    plugin(({addBase}) => {
      addBase({':root': toCssVariables(light)});
    }),
  ],
};
