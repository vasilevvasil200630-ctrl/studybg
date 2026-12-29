import type { LessonData } from '../../types';
import { MON_LESSONS_PRO_EN_B2_A } from './proEnB2A';
import { MON_LESSONS_PRO_EN_B2_B } from './proEnB2B';
import { MON_LESSONS_PRO_DE_B2_A } from './proDeB2A';
import { MON_LESSONS_PRO_DE_B2_B } from './proDeB2B';
import { MON_LESSONS_PRO_EN_B1_A } from './proEnB1A';
import { MON_LESSONS_PRO_EN_B1_B } from './proEnB1B';
import { MON_LESSONS_PRO_DE_B1_A } from './proDeB1A';
import { MON_LESSONS_PRO_DE_B1_B } from './proDeB1B';
import { MON_LESSONS_PRO_EN_B11_A } from './proEnB11A';
import { MON_LESSONS_PRO_EN_B11_B } from './proEnB11B';
import { MON_LESSONS_PRO_DE_B11_A } from './proDeB11A';
import { MON_LESSONS_PRO_DE_B11_B } from './proDeB11B';
import { MON_LESSONS_FR_A1 } from './frA1';
import { MON_LESSONS_FR_A2_8 } from './frA28';
import { MON_LESSONS_FR_A2_11 } from './frA211';
import { MON_LESSONS_FR_B11_8 } from './frB118';
import { MON_LESSONS_FR_B11 } from './frB11';
import { MON_LESSONS_FR_B1 } from './frB1';
import { MON_LESSONS_FR_B21 } from './frB21';
import { MON_LESSONS_ES_A1 } from './esA1';
import { MON_LESSONS_ES_A2_8 } from './esA28';
import { MON_LESSONS_ES_A2_11 } from './esA211';
import { MON_LESSONS_ES_B11_8 } from './esB118';
import { MON_LESSONS_ES_B11 } from './esB11';
import { MON_LESSONS_ES_B1 } from './esB1';
import { MON_LESSONS_ES_B21 } from './esB21';
import { MON_LESSONS_RU_A1 } from './ruA1';
import { MON_LESSONS_RU_A2_8 } from './ruA28';
import { MON_LESSONS_RU_A2_11 } from './ruA211';
import { MON_LESSONS_RU_B11_8 } from './ruB118';
import { MON_LESSONS_RU_B11 } from './ruB11';
import { MON_LESSONS_RU_B1 } from './ruB1';
import { MON_LESSONS_RU_B21 } from './ruB21';

// Уроци: френски, испански, руски, италиански и профилирана подготовка по английски и немски. Всеки нов файл с уроци се добавя тук; темите са в monCurriculum/plannedPrograms.ts.
export const MON_LESSONS_GROUP_LANG_MORE: LessonData[] = [
  ...MON_LESSONS_PRO_EN_B2_A,
  ...MON_LESSONS_PRO_EN_B2_B,
  ...MON_LESSONS_PRO_DE_B2_A,
  ...MON_LESSONS_PRO_DE_B2_B,
  ...MON_LESSONS_PRO_EN_B1_A,
  ...MON_LESSONS_PRO_EN_B1_B,
  ...MON_LESSONS_PRO_DE_B1_A,
  ...MON_LESSONS_PRO_DE_B1_B,
  ...MON_LESSONS_PRO_EN_B11_A,
  ...MON_LESSONS_PRO_EN_B11_B,
  ...MON_LESSONS_PRO_DE_B11_A,
  ...MON_LESSONS_PRO_DE_B11_B,
  ...MON_LESSONS_FR_A1,
  ...MON_LESSONS_FR_A2_8,
  ...MON_LESSONS_FR_A2_11,
  ...MON_LESSONS_FR_B11_8,
  ...MON_LESSONS_FR_B11,
  ...MON_LESSONS_FR_B1,
  ...MON_LESSONS_FR_B21,
  ...MON_LESSONS_ES_A1,
  ...MON_LESSONS_ES_A2_8,
  ...MON_LESSONS_ES_A2_11,
  ...MON_LESSONS_ES_B11_8,
  ...MON_LESSONS_ES_B11,
  ...MON_LESSONS_ES_B1,
  ...MON_LESSONS_ES_B21,
  ...MON_LESSONS_RU_A1,
  ...MON_LESSONS_RU_A2_8,
  ...MON_LESSONS_RU_A2_11,
  ...MON_LESSONS_RU_B11_8,
  ...MON_LESSONS_RU_B11,
  ...MON_LESSONS_RU_B1,
  ...MON_LESSONS_RU_B21,
];
