/** Собствени текстове на StudyBG за слушане и четене (ниво B2). Имената и местата са измислени. */
export interface LangStory { title: string; text: string }
/** Твърдения за „вярно / невярно“, в реда на текста */
export interface TrueFalseStory extends LangStory { items: [statement: string, correct: boolean][] }
/** Въпроси с четири отговора: първият е верният, разбъркват се при генерирането */
export interface ChoiceStory extends LangStory { items: [question: string, right: string, w1: string, w2: string, w3: string][] }
/** Отворени въпроси към третия текст за четене */
export interface OpenStory extends LangStory { items: [question: string, model: string][] }
export interface LanguagePack {
  /** За гласа на браузъра */
  voice: string;
  trueLabel: string;
  falseLabel: string;
  trueFalse: TrueFalseStory[];
  choice: ChoiceStory[];
  open: OpenStory[];
  bestTitle: string;
  letters: string[];
  essays: string[];
  labels: { listening: string; reading: string; writing: string; trueFalse: string; choice: string; open: string; letter: string; essay: string };
}
