import {
  AlertCircle, Award, BookMarked, BookOpen, Calculator, Calendar, Camera, CheckSquare, Clock, Compass, Feather,
  FileText, FlaskConical, Globe, GraduationCap, HelpCircle, Landmark, Layers, Library, ListChecks, MapPin, Mic,
  PenTool, Printer, Quote, Route, Scale, Sigma, Sparkles, Target, Trees, Zap, type LucideIcon,
} from 'lucide-react';
import type { AppNavTab } from '../components/Navbar';
import type { CultureSubTab } from '../components/CultureHero';

/**
 * Подредбата на целия сайт в шест групи. Началната страница, менюто на телефона и
 * „Всички раздели“ на компютъра четат оттук, затова навсякъде редът и имената са еднакви.
 */
export type SiteTarget =
  | { kind: 'tab'; tab: AppNavTab }
  | { kind: 'culture'; subTab: CultureSubTab }
  | { kind: 'action'; action: 'scan' | 'formulas' };

export interface SiteLink {
  label: string;
  hint: string;
  icon: LucideIcon;
  to: SiteTarget;
}

export interface SiteSection {
  id: 'lessons' | 'exams' | 'labs' | 'plan' | 'tools' | 'culture';
  title: string;
  hint: string;
  icon: LucideIcon;
  links: SiteLink[];
}

const tab = (t: AppNavTab, label: string, hint: string, icon: LucideIcon): SiteLink => ({ label, hint, icon, to: { kind: 'tab', tab: t } });
const culture = (s: CultureSubTab, label: string, hint: string, icon: LucideIcon): SiteLink => ({ label, hint, icon, to: { kind: 'culture', subTab: s } });

export const SITE_SECTIONS: SiteSection[] = [
  {
    id: 'lessons',
    title: 'Уроци',
    hint: 'По предмет, клас и училище',
    icon: BookOpen,
    links: [
      tab('catalog', 'Всички уроци', 'Избираш предмет и клас', Library),
      tab('program', 'Моята програма', 'Темите за твоя клас и профил', Route),
      tab('specialties', 'Училища и специалности', 'Гимназии, техникуми и профили', GraduationCap),
      tab('summary', 'Конспект', 'Последно избраният урок', BookOpen),
      tab('flashcards', 'Флашкарти', 'Термини и формули по урока', Layers),
      tab('oralexam', 'Устно изпитване', 'Отговаряш като пред дъската', Mic),
    ],
  },
  {
    id: 'exams',
    title: 'Тестове и изпити',
    hint: 'Матура, ДИППК и бързи въпроси',
    icon: ListChecks,
    links: [
      tab('simulator', 'Изпитен симулатор', 'Пълен вариант за 100 точки', Clock),
      tab('quiz', 'Тест по урока', 'Въпроси с обяснения', ListChecks),
      tab('practice', 'Бърза тренировка', 'По един въпрос и фокус таймер', Target),
      tab('blitz', 'Блиц за 60 секунди', 'Сам или отбор срещу отбор', Zap),
      tab('errorbank', 'Банка с грешки', 'Сгрешените въпроси за преговор', AlertCircle),
      tab('generator', 'Контролни за печат', 'Група А и Б', Printer),
    ],
  },
  {
    id: 'labs',
    title: 'Упражнения по предмети',
    hint: 'БЕЛ, математика, науки, езици',
    icon: FlaskConical,
    links: [
      tab('grammar', 'Граматика и правопис', 'Модул 1 на матурата', PenTool),
      tab('moduletwo', 'Тропи и резюме', 'Модул 2 на матурата', Feather),
      tab('literature', 'Литература', 'Автори, творби и тези', BookMarked),
      tab('mathlab', 'Математика', 'Задачи с решения по стъпки', Sigma),
      tab('sciencelab', 'Природни науки', 'Биология, химия и физика', FlaskConical),
      tab('atlas', 'История и география', 'Договори и райони на карта', MapPin),
      tab('english', 'Английски език', 'Нива B1.1 и B2', Globe),
      tab('civics', 'Гражданско образование', 'Конституция и Европейски съюз', Landmark),
      tab('cases', 'Исторически казуси', 'Задачи с архивни извори', Scale),
    ],
  },
  {
    id: 'plan',
    title: 'План и оценки',
    hint: 'График, оценка и бал',
    icon: Calendar,
    links: [
      tab('planner', 'Моят план', 'Седмичен график до изпита', Calendar),
      tab('calculator', 'Оценка и бал', 'От точки към оценка', Calculator),
    ],
  },
  {
    id: 'tools',
    title: 'Тетрадка и формули',
    hint: 'Сканиране и справочник',
    icon: Camera,
    links: [
      { label: 'Сканирай тетрадка', hint: 'От снимка към конспект', icon: Camera, to: { kind: 'action', action: 'scan' } },
      tab('audit', 'Проверка на тетрадка', 'Какво липсва в записките', CheckSquare),
      { label: 'Формули на МОН', hint: 'Справочник по предмети', icon: FileText, to: { kind: 'action', action: 'formulas' } },
    ],
  },
  {
    id: 'culture',
    title: 'Обща култура и мистерии',
    hint: 'Досиета, карта и куиз',
    icon: Compass,
    links: [
      culture('mysteries', 'Досиета и загадки', 'Царичина, Бастет и други', Compass),
      culture('mysticmap', 'Карта на мистичните зони', 'Местата върху картата', MapPin),
      culture('heritage', 'Български принос и ЮНЕСКО', 'Обекти и открития', Award),
      culture('timeline', 'Хронология', 'Събития от 681 до 1908 г.', Clock),
      culture('cases', 'Отворени казуси', 'Анализ на извори', Scale),
      culture('wonders', 'Природни чудеса', 'Пещери, скали и водопади', Trees),
      culture('trivia', 'Куиз за ерудити', 'Въпроси от всички области', Sparkles),
      culture('myths', 'Факт или конспирация', 'Провери твърдението', HelpCircle),
      culture('wisdom', 'Златен фонд', 'Мисли и мъдрост', Quote),
    ],
  },
];

export const siteTargetKey = (to: SiteTarget): string =>
  to.kind === 'tab' ? `tab:${to.tab}` : to.kind === 'culture' ? `culture:${to.subTab}` : `action:${to.action}`;
