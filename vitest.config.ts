import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Много тестове зареждат всички уроци наведнъж; при паралелно пускане 5 секунди не стигат
export default mergeConfig(viteConfig, defineConfig({
  plugins: [{
    // Кешът на vitest не забелязва нов файл с уроци, когато самият import.meta.glob не е променен
    name: 'no-cache-for-glob',
    configureVitest({ defineCacheKeyGenerator }) {
      defineCacheKeyGenerator(({ sourceCode }) => (sourceCode.includes('import.meta.glob') ? false : undefined));
    },
  }],
  test: { testTimeout: 120_000, hookTimeout: 180_000 },
}));
