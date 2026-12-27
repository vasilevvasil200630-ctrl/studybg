import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Много тестове зареждат всички уроци наведнъж; при паралелно пускане 5 секунди не стигат
export default mergeConfig(viteConfig, defineConfig({ test: { testTimeout: 120_000, hookTimeout: 180_000 } }));
