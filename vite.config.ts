import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // Без 'GEMINI_': всяка такава променлива би се вградила публично в бъндъла
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  build: {
    // Шрифтовете остават отделни файлове: защитата на сайта (font-src 'self') блокира вградените.
    assetsInlineLimit: (file: string) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined),
    target: 'es2022',
    cssMinify: true,
    modulePreload: {
      polyfill: false,
    },
    chunkSizeWarningLimit: 1700,
    rollupOptions: {
      output: {
        manualChunks(rawId: string) {
          const id = rawId.replace(/\\/g, '/');
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/@supabase/')) {
            return 'vendor-supabase';
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('curriculumDatabase')) {
            return 'data-curriculum-seed';
          }
          if (id.includes('schoolsSpecialtiesDatabase')) {
            return 'data-schools-specialties';
          }
          if (id.includes('bulgarianCurriculumTree')) {
            return 'data-curriculum-tree';
          }
          if (id.includes('src/data/monFormulaSheets') || id.includes('src/data/formulaSheets/dzi')) {
            return 'data-formula-sheets';
          }
          if (id.includes('cultureExpansionData')) {
            return 'data-culture-expansion';
          }
          if (id.includes('generalKnowledgeData')) {
            return 'data-culture-core';
          }
          if (id.includes('src/data/historicalCasesData')) {
            return 'data-cases';
          }
          if (id.includes('src/data/literatureDatabase')) {
            return 'data-literature';
          }
          if (id.includes('src/data/grammarDatabase')) {
            return 'data-grammar';
          }
          if (id.includes('src/data/moduleTwoBelDatabase')) {
            return 'data-bel-mod2';
          }
          if (id.includes('src/data/mathStemDatabase')) {
            return 'data-math-stem';
          }
          if (id.includes('src/data/historyGeoDatabase')) {
            return 'data-history-geo';
          }
          if (id.includes('src/data/englishDziDatabase')) {
            return 'data-english-dzi';
          }
          if (id.includes('src/data/civicsEuDatabase')) {
            return 'data-civics-eu';
          }
          if (id.includes('src/data/examModulesData')) {
            return 'data-exam-modules';
          }
          // Изпитните варианти: отделно математика, БЕЛ, профилирани и чертежите — свалят се паралелно и се кешират поотделно
          if (id.includes('src/components/exam-engine/figures')) {
            return 'exam-figures';
          }
          if (id.includes('src/data/officialPapers/') && /Bel20\d\d/.test(id)) {
            return 'data-exam-bel';
          }
          if (id.includes('src/data/officialPapers/') || id.includes('src/data/integratedSamples/') || id.includes('src/data/nvo10Integrated2027/')) {
            return 'data-exam-math';
          }
          if (id.includes('src/data/dziProfilePapers/variant2/')) {
            return 'data-exam-profile-v2';
          }
          if (id.includes('src/data/dziProfilePapers/')) {
            return 'data-exam-profile-v1';
          }
          if (id.includes('src/data/dippkPapers/variant2/')) {
            return 'data-exam-dippk-v2';
          }
          if (id.includes('src/data/dippkPapers/')) {
            return 'data-exam-dippk-v1';
          }
          // Всеки файл с уроци е отделен: сваля се само когато трябва урок от него (src/data/lessonPacks.ts)
          if (id.includes('src/data/monLessons/hydrateMonLessons') || id.includes('src/data/monLessons/writeLessons')) {
            return 'lessons-runtime';
          }
          if (id.includes('src/data/lessonIndex/')) {
            return id.includes('search.txt') ? 'lessons-search' : 'lessons-index';
          }
        }
      }
    }
  }
})
