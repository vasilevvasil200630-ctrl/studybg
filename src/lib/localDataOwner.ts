import { COOKIE_STORAGE_KEY } from './consent';

/**
 * Чии са учебните данни в този браузър. На общ компютър двама ученици ползват едно и също
 * localStorage — без тази проверка прогресът на първия би се качил в профила на втория.
 * При смяна данните на предишния се прибират (не се трият) и се връщат, когато той влезе отново.
 */
export const LOCAL_OWNER_KEY = 'studybg_local_owner_v1';
export const CACHED_PROFILE_KEY = 'studybg_cached_google_profile_v1';
export const LAST_SYNC_AT_KEY = 'studybg_last_cloud_sync_v1';
const STASH_PREFIX = 'studybg_stash_v1_';
const GUEST = 'guest';

/** Настройки на самото устройство и служебни записи — не са учебни данни на ученика */
const NOT_STUDENT_DATA = new Set<string>([
  COOKIE_STORAGE_KEY,
  LOCAL_OWNER_KEY,
  CACHED_PROFILE_KEY,
  LAST_SYNC_AT_KEY,
  'studybg_chunk_reload_at'
]);

const stashKey = (owner: string): string => `${STASH_PREFIX}${owner}`;

const studentKeys = (storage: Storage): string[] => {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith('studybg_') && !k.startsWith(STASH_PREFIX) && !NOT_STUDENT_DATA.has(k)) keys.push(k);
  }
  return keys;
};

/** Прибира текущите данни под `from` и вади тези на `to`. При грешка връща всичко както е било. */
function switchLocalData(from: string, to: string, storage: Storage): void {
  const current = studentKeys(storage).map((k) => [k, storage.getItem(k) ?? ''] as const);
  const incomingRaw = storage.getItem(stashKey(to));
  const incoming = incomingRaw ? (JSON.parse(incomingRaw) as Record<string, string>) : {};
  const previousFromStash = storage.getItem(stashKey(from));

  try {
    for (const [k] of current) storage.removeItem(k);
    storage.removeItem(stashKey(to));
    if (current.length > 0) storage.setItem(stashKey(from), JSON.stringify(Object.fromEntries(current)));
    for (const [k, v] of Object.entries(incoming)) storage.setItem(k, v);
    if (to === GUEST) storage.removeItem(LOCAL_OWNER_KEY);
    else storage.setItem(LOCAL_OWNER_KEY, to);
    storage.removeItem(LAST_SYNC_AT_KEY);
  } catch (err) {
    for (const k of Object.keys(incoming)) storage.removeItem(k);
    storage.removeItem(stashKey(from));
    for (const [k, v] of current) storage.setItem(k, v);
    if (previousFromStash !== null) storage.setItem(stashKey(from), previousFromStash);
    if (incomingRaw !== null) storage.setItem(stashKey(to), incomingRaw);
    throw err;
  }
}

/**
 * Извиква се преди всяко качване в облака. `true` = данните в браузъра току-що бяха сменени
 * и страницата трябва да се презареди. Данни без собственик (учено преди вход) остават за влезлия.
 */
export function claimLocalData(userId: string, storage: Storage): boolean {
  const owner = storage.getItem(LOCAL_OWNER_KEY);
  if (owner === userId) return false;
  if (!owner && storage.getItem(stashKey(userId)) === null) {
    storage.setItem(LOCAL_OWNER_KEY, userId);
    return false;
  }
  switchLocalData(owner ?? GUEST, userId, storage);
  return true;
}

/** „Общ компютър“: след изход следващият човек не вижда данните на ученика. */
export function hideLocalData(userId: string, storage: Storage): void {
  switchLocalData(storage.getItem(LOCAL_OWNER_KEY) ?? userId, GUEST, storage);
}

/** Данните на друг вписан ученик не бива да се качват в тази сесия. */
export function isForeignLocalData(userId: string, storage: Storage): boolean {
  const owner = storage.getItem(LOCAL_OWNER_KEY);
  return owner !== null && owner !== userId;
}

/** Прибраните данни на други ученици не се пипат, когато някой изтрива своите. */
export function isOtherStudentsStash(key: string, userId: string | null): boolean {
  return key.startsWith(STASH_PREFIX) && key !== stashKey(GUEST) && (userId === null || key !== stashKey(userId));
}
