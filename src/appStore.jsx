import React, { createContext, useContext, useState } from 'react';
import { create, createStore, useStore } from 'zustand';
import { sample } from './ledger';
import { deleteLot, loadMovements, saveMovements, supabase } from './supabase';
import { chestMilestone, initialStoryProgress } from './storyTrophies';
import { wallpaperById } from './storyWallpapers';
import { claimResaleWallpaper, loadResalePath, markResaleChestsSeen } from './resalePathApi';

const demoLedger = 'revendi.demo.ledger';
const demoSession = 'revendi.demo.session';
const WorkspaceContext = createContext(null);

export const useAuth = create(set => ({
  account: undefined,
  demoLoggedIn: !supabase && sessionStorage.getItem(demoSession) === 'active',
  setAccount: account => set({ account }),
  loginDemo: () => {
    sessionStorage.setItem(demoSession, 'active');
    set({ demoLoggedIn: true });
  },
  logout: async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } else {
      sessionStorage.removeItem(demoSession);
      set({ demoLoggedIn: false });
    }
  },
}));

function createWorkspaceStore(userId) {
  let storyRequest = 0;
  const dismissed = new Set();
  return createStore((set, get) => ({
    rows: userId ? [] : JSON.parse(localStorage.getItem(demoLedger) || 'null') ?? sample,
    loadState: userId ? 'loading' : 'ready',
    ledgerRevision: 0,
    profile: null,
    profileStatus: userId ? 'loading' : 'unavailable',
    profileRevision: 0,
    storyStatus: userId ? 'loading' : 'ready',
    storyProgress: initialStoryProgress,
    storyPath: null,
    realLevelPeak: null,
    chestQueue: [],
    drawer: false,
    movement: null,
    notice: null,
    incomingNotification: null,

    setDrawer: drawer => set({ drawer }),
    setMovement: movement => set({ movement }),
    setIncomingNotification: incomingNotification => set({ incomingNotification }),
    notify: message => set({ notice: { message } }),
    clearNotice: () => set({ notice: null }),
    setProfile: profile => set({ profile }),
    retryLedger: () => set(state => ({ loadState: 'loading', ledgerRevision: state.ledgerRevision + 1 })),
    retryProfile: () => set(state => ({ profileStatus: 'loading', profileRevision: state.profileRevision + 1 })),

    async loadLedger(signal) {
      if (!userId) return;
      try {
        const rows = await loadMovements(userId, signal);
        if (!signal.aborted) set({ rows, loadState: 'ready' });
      } catch {
        if (!signal.aborted) set({ loadState: 'error' });
      }
    },

    async loadStory(signal) {
      if (!userId) return;
      const request = ++storyRequest;
      try {
        const { path, highestLevel, pending, claimedWallpapers } = await loadResalePath(userId, signal);
        if (signal?.aborted || request !== storyRequest) return;
        set(({ storyProgress, chestQueue }) => {
          const queued = new Set(chestQueue.flatMap(chest => chest.levels));
          const levels = pending.filter(level => !queued.has(level) && !dismissed.has(level));
          return {
            storyStatus: 'ready',
            storyPath: path,
            storyProgress: {
              ...storyProgress, highestLevel: Math.max(storyProgress.highestLevel, highestLevel),
              claimedWallpapers: [...new Set([...storyProgress.claimedWallpapers, ...claimedWallpapers])],
            },
            chestQueue: levels.length ? [...chestQueue, { id: crypto.randomUUID(), level: highestLevel, levels }] : chestQueue,
          };
        });
      } catch {
        if (!signal?.aborted && request === storyRequest) set({ storyStatus: 'error' });
      }
    },

    async loadProfile(signal) {
      if (!userId) return;
      try {
        const { data, error } = await supabase.from('revendi_profiles')
          .select('display_name,wizard_name,birth_date')
          .eq('user_id', userId).abortSignal(signal).maybeSingle();
        if (error) throw error;
        if (!signal.aborted) set({ profile: data, profileStatus: 'ready' });
      } catch {
        if (!signal.aborted) set({ profileStatus: 'error' });
      }
    },

    async saveEntries(entries) {
      if (userId) await saveMovements(entries);
      set(({ rows }) => {
        const updated = [...rows, ...entries];
        if (!userId) {
          try { localStorage.setItem(demoLedger, JSON.stringify(updated)); }
          catch { throw new Error('El navegador no pudo guardar el movimiento.'); }
        }
        return { rows: updated, movement: null, notice: { message: 'Movimiento guardado.' } };
      });
      if (userId) void get().loadStory();
    },

    async removeLot(id) {
      if (get().rows.some(row => row.type === 'sale' && row.ref === id)) {
        throw new Error('Este lote tiene ventas registradas.');
      }
      if (userId) await deleteLot(id);
      set(({ rows }) => {
        const updated = rows.filter(row => row.id !== id && !(row.type === 'expense' && row.ref === id));
        if (!userId) localStorage.setItem(demoLedger, JSON.stringify(updated));
        return { rows: updated, notice: { message: 'Lote eliminado.' } };
      });
      if (userId) void get().loadStory();
    },

    chooseStoryLevel: activeIndex => set(({ storyProgress, chestQueue }) => {
      const nextLevel = activeIndex + 1;
      const celebration = chestMilestone(storyProgress.highestLevel, nextLevel);
      return {
        storyProgress: { ...storyProgress, activeIndex, highestLevel: Math.max(storyProgress.highestLevel, nextLevel) },
        chestQueue: celebration ? [...chestQueue, celebration] : chestQueue,
      };
    }),

    syncStoryLevel: realLevel => set(state => {
      if (state.realLevelPeak !== null && realLevel <= state.realLevelPeak) return state;
      const { realLevelPeak, storyProgress, chestQueue } = state;
      const celebration = realLevelPeak === null ? null : chestMilestone(realLevelPeak, realLevel);
      return {
        realLevelPeak: realLevel,
        storyProgress: { ...storyProgress, highestLevel: Math.max(storyProgress.highestLevel, realLevel) },
        chestQueue: celebration ? [...chestQueue, celebration] : chestQueue,
      };
    }),

    useRealLevel: () => set(({ storyProgress }) => ({ storyProgress: { ...storyProgress, activeIndex: null } })),
    dismissChest() {
      const { chestQueue } = get();
      const chest = chestQueue[0];
      if (!chest) return;
      chest.levels.forEach(level => dismissed.add(level));
      set({ chestQueue: chestQueue.slice(1) });
      if (userId) void markResaleChestsSeen(chest.levels).catch(() => {
        chest.levels.forEach(level => dismissed.delete(level));
        get().notify('No se pudo guardar que viste el cofre. Podrás verlo de nuevo.');
      });
    },

    async claimWallpaper(id) {
      const wallpaper = wallpaperById.get(id);
      const { storyProgress } = get();
      if (!wallpaper || wallpaper.level > storyProgress.highestLevel || storyProgress.claimedWallpapers.includes(id)) return;
      try {
        if (userId) await claimResaleWallpaper(id);
        set(state => ({
          storyProgress: {
            ...state.storyProgress,
            claimedWallpapers: [...new Set([...state.storyProgress.claimedWallpapers, id])],
          },
          notice: { message: 'Fondo desbloqueado en Galería.' },
        }));
      } catch {
        get().notify('No pudimos guardar el fondo. Intenta recogerlo de nuevo.');
      }
    },
  }));
}

export function WorkspaceProvider({ userId, children }) {
  const [store] = useState(() => createWorkspaceStore(userId));
  return <WorkspaceContext.Provider value={store}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(selector) {
  return useStore(useContext(WorkspaceContext), selector);
}
