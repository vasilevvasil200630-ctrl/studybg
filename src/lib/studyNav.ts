import {
  BookOpen,
  Layers,
  ListChecks,
  Mic,
  CheckSquare,
  Clock,
  AlertCircle,
  Printer,
  Calculator,
  Calendar,
  PenTool,
  Feather,
  BookMarked,
  Sigma,
  FlaskConical,
  MapPin,
  Globe,
  Landmark,
  Zap,
  Scale,
  Library,
  GraduationCap,
  Route,
  Home,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { AppNavTab } from '../components/Navbar';

/**
 * Една дефиниция за навигацията на Учебната академия.
 * Страничното меню, горната лента и заглавието на страницата четат оттук,
 * затова имената на разделите винаги съвпадат.
 */

export type StudyNavItem = {
  tab: AppNavTab;
  label: string;
  icon: LucideIcon;
};

export type StudyNavGroup = {
  title: string;
  items: StudyNavItem[];
};

/** Инструментите, които работят върху избрания урок — менюто ги показва под картата на урока */
export const LESSON_TABS: ReadonlySet<AppNavTab> = new Set<AppNavTab>(['summary', 'flashcards', 'quiz', 'audit']);

export const STUDY_NAV_GROUPS: StudyNavGroup[] = [
  {
    title: 'Избраният урок',
    items: [
      { tab: 'summary', label: 'Конспект', icon: BookOpen },
      { tab: 'flashcards', label: 'Флашкарти', icon: Layers },
      { tab: 'quiz', label: 'Тест по урока', icon: ListChecks },
      { tab: 'oralexam', label: 'Устно изпитване', icon: Mic },
      { tab: 'audit', label: 'Проверка на тетрадка', icon: CheckSquare },
    ],
  },
  {
    title: 'Уроци',
    items: [
      { tab: 'catalog', label: 'Всички уроци', icon: Library },
      { tab: 'program', label: 'Моята програма', icon: Route },
      { tab: 'specialties', label: 'Училища и специалности', icon: GraduationCap },
    ],
  },
  {
    title: 'Тестове и изпити',
    items: [
      { tab: 'simulator', label: 'Изпитен симулатор', icon: Clock },
      { tab: 'practice', label: 'Бърза тренировка', icon: Target },
      { tab: 'blitz', label: 'Блиц за 60 секунди', icon: Zap },
      { tab: 'errorbank', label: 'Банка с грешки', icon: AlertCircle },
      { tab: 'generator', label: 'Контролни за печат', icon: Printer },
    ],
  },
  {
    title: 'Упражнения по предмети',
    items: [
      { tab: 'grammar', label: 'Граматика и правопис', icon: PenTool },
      { tab: 'moduletwo', label: 'Тропи и резюме', icon: Feather },
      { tab: 'literature', label: 'Литература', icon: BookMarked },
      { tab: 'mathlab', label: 'Математика', icon: Sigma },
      { tab: 'sciencelab', label: 'Природни науки', icon: FlaskConical },
      { tab: 'atlas', label: 'История и география', icon: MapPin },
      { tab: 'english', label: 'Английски език', icon: Globe },
      { tab: 'civics', label: 'Гражданско образование', icon: Landmark },
      { tab: 'cases', label: 'Исторически казуси', icon: Scale },
    ],
  },
  {
    title: 'План и оценки',
    items: [
      { tab: 'planner', label: 'Моят план', icon: Calendar },
      { tab: 'calculator', label: 'Оценка и бал', icon: Calculator },
    ],
  },
];

/** Най-честите места — долната лента на телефона */
export const MOBILE_PRIMARY_TABS: StudyNavItem[] = [
  { tab: 'home', label: 'Начало', icon: Home },
  { tab: 'summary', label: 'Урок', icon: BookOpen },
  { tab: 'quiz', label: 'Тест', icon: ListChecks },
  { tab: 'simulator', label: 'Изпит', icon: Clock },
  { tab: 'program', label: 'Програма', icon: Route },
];

type PageMeta = { title: string; description: string };

/** Заглавие и едно изречение за всеки раздел, който не е урок */
export function getStudyPageMeta(tab: AppNavTab, totalLessons: number): PageMeta | null {
  switch (tab) {
    case 'specialties':
      return { title: 'Училища и специалности', description: 'Предметите и профилите по видове гимназии и техникуми, от 8. до 12. клас.' };
    case 'program':
      return { title: 'Моята програма', description: 'Предметите и темите по учебните програми на МОН за твоя клас, училище и профил.' };
    case 'planner':
      return { title: 'Моят план', description: 'Колко време остава до изпита, седмичен график, Родителски портал и готовност по теми.' };
    case 'grammar':
      return { title: 'Граматика и правопис', description: 'Задачи от Модул 1 на ДЗИ и гимназиален етап (8.–12. клас) по нормите на БАН.' };
    case 'moduletwo':
      return { title: 'Тропи, пароними и резюме', description: 'Модул 2 на ДЗИ и гимназиален етап: изразни средства, лексика и резюме.' };
    case 'literature':
      return { title: 'Литература', description: 'Задължителните автори и творби за ДЗИ и помощ за теза към 41. задача (есе и ЛИС).' };
    case 'mathlab':
      return { title: 'Математика', description: 'Задачи с отворен отговор и пълни решения стъпка по стъпка за ДЗИ и профилирана подготовка.' };
    case 'sciencelab':
      return { title: 'Природни науки', description: 'Биология, химия и физика: ДНК и белтъци, йонни реакции, закон на Ом.' };
    case 'oralexam':
      return { title: 'Устно изпитване', description: 'Отговаряш на глас или писмено по избрания урок, а ключовите понятия се отбелязват.' };
    case 'atlas':
      return { title: 'История и география', description: 'Мирните договори от 681 до 1947 г. и шестте района за планиране (NUTS 2).' };
    case 'english':
      return { title: 'Английски език', description: 'ДЗИ (B1.1 и B2) и профилирана подготовка: Use of English и Writing.' };
    case 'civics':
      return { title: 'Гражданско образование', description: 'Конституцията, разделението на властите, Кодекс на труда и Европейският съюз.' };
    case 'practice':
      return { title: 'Бърза тренировка', description: 'Въпроси един по един, фокус таймер и флашкарти от всички предмети.' };
    case 'blitz':
      return { title: 'Блиц за 60 секунди', description: 'Бързи въпроси срещу часовника — сам или отбор срещу отбор в час.' };
    case 'cases':
      return { title: 'Исторически казуси', description: 'Задачи с архивни извори за ДЗИ по история, 11.–12. клас.' };
    case 'calculator':
      return { title: 'Оценка и бал', description: 'От точки към оценка по скалата на МОН за ДЗИ, ДИППК и състезателен бал.' };
    case 'errorbank':
      return { title: 'Банка с грешки', description: 'Въпросите, на които си сгрешил, събрани за повторение.' };
    case 'catalog':
      return { title: 'Всички уроци', description: `Всички ${totalLessons} урока по програмите на МОН за гимназиален етап и ДЗИ.` };
    case 'simulator':
      return { title: 'Изпитен симулатор', description: 'Изпит по текущия урок или пълен 100-точков вариант на МОН за ДЗИ и ДИППК — с таймер, ключ и точки.' };
    case 'generator':
      return { title: 'Контролни за печат', description: 'Варианти А и Б по избран урок и изпитни билети за ДИППК, готови за принтиране.' };
    default:
      return null;
  }
}

/** Етикетът от менюто за даден раздел (за горната лента) */
export function getStudyNavLabel(tab: AppNavTab): string | null {
  for (const group of STUDY_NAV_GROUPS) {
    const hit = group.items.find((i) => i.tab === tab);
    if (hit) return hit.label;
  }
  return null;
}
