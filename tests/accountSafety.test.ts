import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_OWNER_KEY, claimLocalData, hideLocalData, isForeignLocalData } from '../src/lib/localDataOwner';

class MemoryStorage {
  private m = new Map<string, string>();
  limit = Infinity;
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  setItem(k: string, v: string) {
    const rest = [...this.m].filter(([x]) => x !== k).reduce((n, [x, y]) => n + x.length + y.length, 0);
    if (rest + k.length + v.length > this.limit) throw new Error('QuotaExceededError');
    this.m.set(k, v);
  }
  dump() { return Object.fromEntries(this.m); }
}

const PROGRESS = 'studybg_user_progress_v1';
const NOTES = 'studybg_lesson_notes_v1_bel-1';
const PARENT = 'studybg_parent_portal_v1';
let s: MemoryStorage;
const st = () => s as unknown as Storage;

beforeEach(() => { s = new MemoryStorage(); });

describe('общ компютър: данните на двама ученици не се смесват', () => {
  it('ученото преди първия вход остава за влезлия', () => {
    s.setItem(PROGRESS, 'мое');
    expect(claimLocalData('A', st())).toBe(false);
    expect(s.getItem(PROGRESS)).toBe('мое');
    expect(claimLocalData('A', st())).toBe(false);
  });

  it('вторият ученик не получава нищо от първия, а първият си връща всичко', () => {
    s.setItem('studybg_cookie_consent', 'c');
    s.setItem(PROGRESS, 'A');
    s.setItem(NOTES, 'бележки A');
    s.setItem(PARENT, 'родител A');
    claimLocalData('A', st());
    expect(isForeignLocalData('B', st())).toBe(true);
    expect(claimLocalData('B', st())).toBe(true);
    expect([PROGRESS, NOTES, PARENT].map((k) => s.getItem(k))).toEqual([null, null, null]);
    expect(s.getItem('studybg_cookie_consent')).toBe('c');
    s.setItem(PROGRESS, 'B');
    expect(claimLocalData('A', st())).toBe(true);
    expect([PROGRESS, NOTES, PARENT].map((k) => s.getItem(k))).toEqual(['A', 'бележки A', 'родител A']);
  });

  it('„скрий данните ми“: следващият гост не ги вижда, при нов вход се връщат', () => {
    s.setItem(PROGRESS, 'A');
    claimLocalData('A', st());
    hideLocalData('A', st());
    expect(s.getItem(PROGRESS)).toBeNull();
    s.setItem(PROGRESS, 'гост');
    expect(claimLocalData('A', st())).toBe(true);
    expect(s.getItem(PROGRESS)).toBe('A');
  });

  it('при липса на място не се губи и не се сменя нищо', () => {
    s.setItem(PROGRESS, '"'.repeat(200));
    claimLocalData('A', st());
    const before = s.dump();
    s.limit = 320;
    expect(() => claimLocalData('B', st())).toThrow();
    expect(s.dump()).toEqual(before);
  });
});

describe('вход и изтриване казват истината', () => {
  const rpc = vi.fn();
  const del = vi.fn();
  const upsert = vi.fn();
  const oauth = vi.fn();
  let session: unknown;

  const load = async () => {
    vi.resetModules();
    vi.doMock('../src/services/supabaseClient', () => ({
      supabase: {
        rpc,
        auth: { signOut: vi.fn(async () => ({ error: null })), signInWithOAuth: oauth },
        from: () => ({
          delete: () => ({ eq: del }),
          upsert,
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) })
        })
      },
      getExistingSupabaseSession: async () => session
    }));
    return import('../src/services/authService');
  };

  beforeEach(() => {
    vi.stubGlobal('localStorage', s);
    session = { user: { id: 'B', email: null, app_metadata: { provider: 'google' }, user_metadata: {} } };
    s.setItem('studybg_cached_google_profile_v1', JSON.stringify({ id: 'B', provider: 'google' }));
    s.setItem(PROGRESS, '{}');
    for (const f of [rpc, del, upsert, oauth]) f.mockReset();
  });
  afterEach(() => { vi.doUnmock('../src/services/supabaseClient'); vi.unstubAllGlobals(); });

  it('ако облакът откаже, нищо локално не се трие и се връща грешка', async () => {
    rpc.mockResolvedValue({ error: { code: 'X' } });
    del.mockResolvedValue({ error: { code: '500', message: 'x' } });
    const { authService, describeAccountDeletion } = await load();
    const res = await authService.deleteCloudAccountDataAndSignOut();
    expect(res.ok).toBe(false);
    expect(s.getItem(PROGRESS)).toBe('{}');
    expect(describeAccountDeletion(res)).toContain('Нищо не беше изтрито');
  });

  it('изтрива целия акаунт, а без функцията в базата казва, че записът за вход остава', async () => {
    rpc.mockResolvedValue({ error: null });
    let m = await load();
    expect((await m.authService.deleteCloudAccountDataAndSignOut()).cloud).toBe('account');
    expect(s.getItem(PROGRESS)).toBeNull();

    rpc.mockResolvedValue({ error: { code: 'PGRST202' } });
    del.mockResolvedValue({ error: null });
    m = await load();
    const res = await m.authService.deleteCloudAccountDataAndSignOut();
    expect(res.cloud).toBe('data');
    expect(m.describeAccountDeletion(res)).toContain('Записът за вход');
  });

  it('чужди данни не се качват: страницата се презарежда преди първия запис', async () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload }, dispatchEvent: vi.fn(), addEventListener: vi.fn() });
    s.setItem(LOCAL_OWNER_KEY, 'A');
    const { authService } = await load();
    await authService.syncUserProfileAndProgressWithCloud();
    expect(reload).toHaveBeenCalledOnce();
    expect(upsert).not.toHaveBeenCalled();
    expect(s.getItem(PROGRESS)).toBeNull();
  });

  it('при недостъпен сървър не напуска сайта; при работещ не иска дълготраен достъп', async () => {
    const { authService } = await load();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('dns'); }));
    const off = await authService.signInWithGoogle();
    expect(off.ok).toBe(false);
    expect(off.error).toContain('временно не работи');
    expect(oauth).not.toHaveBeenCalled();

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ external: { google: true } }))));
    oauth.mockResolvedValue({ data: { url: 'x' }, error: null });
    expect((await authService.signInWithGoogle()).ok).toBe(true);
    expect(JSON.stringify(oauth.mock.calls[0])).not.toContain('offline');
  });
});
