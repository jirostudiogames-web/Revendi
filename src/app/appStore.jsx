import React, { createContext, useContext, useState } from 'react';
import { createStore, useStore } from 'zustand';
import { isLot, sample, summarize } from '../features/ledger/ledger';
import { fetchSalesChannels, persistSalesChannel, readDemoChannels, sortSalesChannels, writeDemoChannels } from '../features/ledger/salesChannels';
import { supabase } from '../shared/api/supabase';
import { deleteLot, loadMovements, saveMovements, updateLot, updateMovement } from '../features/ledger/ledgerApi';
import { chestMilestone, initialStoryProgress } from '../features/progression/storyTrophies';
import { wallpaperById } from '../features/progression/storyWallpapers';
import { claimResaleWallpaper, loadResalePath, markResaleChestsSeen } from '../features/progression/resalePathApi';

const demoLedger = 'revendi.demo.ledger';
const WorkspaceContext = createContext(null);

function readDemoLedger() {
  try {
    const rows = JSON.parse(localStorage.getItem(demoLedger));
    return Array.isArray(rows) ? rows : sample;
  } catch {
    return sample;
  }
}

function createWorkspaceStore(userId) {
  let ledgerRequest = 0;
  let storyRequest = 0;
  let channelsRequest = 0;
  let profileRequest = 0;
  let ledgerMutation = 0;
  let businessEpoch = 0;
  const dismissed = new Set();
  return createStore((set, get) => ({
    rows: userId ? [] : readDemoLedger(),
    loadState: userId ? 'loading' : 'ready',
    ledgerRevision: 0,
    salesChannels: userId ? [] : readDemoChannels(),
    salesChannelsStatus: userId ? 'loading' : 'ready',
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
    setProfile: profile => {
      profileRequest += 1;
      set({ profile, profileStatus: 'ready' });
    },
    retryLedger: () => set(state => ({ loadState: 'loading', ledgerRevision: state.ledgerRevision + 1 })),
    retryProfile: () => set(state => ({ profileStatus: 'loading', profileRevision: state.profileRevision + 1 })),

    async loadChannels(signal) {
      if (!userId) return;
      const request = ++channelsRequest;
      set({ salesChannelsStatus: 'loading' });
      try {
        const data = await fetchSalesChannels(userId, signal);
        if (!signal?.aborted && request === channelsRequest) {
          set({ salesChannels: sortSalesChannels(data), salesChannelsStatus: 'ready' });
        }
      } catch {
        if (!signal?.aborted && request === channelsRequest) set({ salesChannelsStatus: 'error' });
      }
    },

    async saveChannel(id, updates) {
      const changes = { ...updates };
      if ('name' in changes) {
        changes.name = changes.name.normalize('NFKC').trim();
        if (!changes.name || Array.from(changes.name).length > 60) {
          throw new Error('Escribe un nombre de entre 1 y 60 caracteres.');
        }
      }

      const epoch = businessEpoch;
      let saved;
      if (userId) saved = await persistSalesChannel(userId, id, changes);
      else {
        const { salesChannels } = get();
        const existing = salesChannels.find(channel => channel.id === id);
        if (id && !existing) throw new Error('No se encontró el canal.');
        if (changes.name && salesChannels.some(channel =>
          channel.id !== id && channel.name.toLowerCase() === changes.name.toLowerCase())) {
          throw new Error('Ya tienes un canal con ese nombre.');
        }
        saved = { ...(existing ?? { id: crypto.randomUUID(), archived: false }), ...changes };
      }

      if (epoch !== businessEpoch) {
        void get().loadChannels();
        return;
      }
      channelsRequest += 1;
      set(({ salesChannels }) => {
        const list = sortSalesChannels([...salesChannels.filter(channel => channel.id !== saved.id), saved]);
        if (!userId) writeDemoChannels(list);
        return { salesChannels: list, salesChannelsStatus: 'ready' };
      });
    },

    resetBusinessState() {
      businessEpoch += 1;
      ledgerRequest += 1;
      channelsRequest += 1;
      storyRequest += 1;
      dismissed.clear();
      set({
        rows: [], loadState: 'ready', salesChannels: [], salesChannelsStatus: 'ready',
        storyProgress: initialStoryProgress, storyStatus: 'ready', realLevelPeak: null,
        chestQueue: [], movement: null, notice: { message: 'Datos del negocio restablecidos.' },
      });
    },

    async loadLedger(signal) {
      if (!userId) return;
      const request = ++ledgerRequest;
      const mutation = ledgerMutation;
      try {
        const rows = await loadMovements(userId, signal);
        if (signal?.aborted || request !== ledgerRequest) return;
        if (mutation !== ledgerMutation) {
          void get().loadLedger(signal);
          return;
        }
        set({ rows, loadState: 'ready' });
      } catch {
        if (!signal?.aborted && request === ledgerRequest) set({ loadState: 'error' });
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
      const request = ++profileRequest;
      try {
        const { data, error } = await supabase.from('revendi_profiles')
          .select('display_name,wizard_name,birth_date')
          .eq('user_id', userId).abortSignal(signal).maybeSingle();
        if (error) throw error;
        if (!signal.aborted && request === profileRequest) set({ profile: data, profileStatus: 'ready' });
      } catch {
        if (!signal.aborted && request === profileRequest) set({ profileStatus: 'error' });
      }
    },

    async saveEntries(entries) {
      const epoch = businessEpoch;
      if (userId) await saveMovements(entries);
      if (epoch !== businessEpoch) {
        void get().loadLedger();
        void get().loadStory();
        return;
      }
      ledgerMutation += 1;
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

    async saveEditedMovement(previous, changes) {
      const epoch = businessEpoch;
      if (!get().rows.some(row => row.id === previous.id)) throw new Error('No encontramos ese movimiento.');
      const saved = userId ? await updateMovement(previous, changes) : changes;
      if (epoch !== businessEpoch) {
        void get().loadLedger();
        void get().loadStory();
        return;
      }
      ledgerMutation += 1;
      set(({ rows }) => {
        const updated = rows.map(row => row.id === previous.id ? { ...row, ...saved } : row);
        if (!userId) localStorage.setItem(demoLedger, JSON.stringify(updated));
        return { rows: updated, movement: null, notice: { message: 'Movimiento actualizado.' } };
      });
      if (userId) void get().loadStory();
    },

    async saveLot(lot, changes) {
      const epoch = businessEpoch;
      const { rows } = get();
      if (!rows.some(row => row.id === lot.id && isLot(row))) throw new Error('Ya no encontramos ese lote.');
      const saved = userId ? await updateLot(lot, changes) : changes;
      if (!userId) {
        const sales = rows.filter(row => row.type === 'sale' && row.ref === lot.id);
        const sold = sales.reduce((quantity, sale) => quantity + sale.qty, 0);
        if (!lot.unlimited_stock && changes.qty < sold) throw new Error('La cantidad no puede quedar por debajo de las piezas vendidas.');
        if (changes.date !== lot.date && sales.some(sale => sale.date < changes.date)) {
          throw new Error('La fecha del lote no puede ser posterior a su primera venta.');
        }
        const oldOutlay = lot.type === 'purchase' && !lot.initial_stock ? lot.amount : 0;
        const newOutlay = changes.type === 'purchase' && !changes.initial_stock ? changes.amount : 0;
        if (newOutlay > oldOutlay && newOutlay - oldOutlay > summarize(rows).cash) {
          throw new Error('La diferencia de costo supera el saldo disponible en caja.');
        }
      }
      if (epoch !== businessEpoch) {
        void get().loadLedger();
        void get().loadStory();
        return;
      }
      ledgerMutation += 1;
      set(({ rows }) => {
        const updated = rows.map(row => row.id === lot.id ? { ...row, ...saved } : row);
        if (!userId) {
          try { localStorage.setItem(demoLedger, JSON.stringify(updated)); }
          catch { throw new Error('El navegador no pudo guardar el lote.'); }
        }
        return { rows: updated, notice: { message: 'Lote actualizado.' } };
      });
      if (userId) void get().loadStory();
    },

    async removeLot(id) {
      if (get().rows.some(row => row.type === 'sale' && row.ref === id)) {
        throw new Error('Este lote tiene ventas registradas.');
      }
      const epoch = businessEpoch;
      if (userId) await deleteLot(id);
      if (epoch !== businessEpoch) {
        void get().loadLedger();
        void get().loadStory();
        return;
      }
      ledgerMutation += 1;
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
      const epoch = businessEpoch;
      const chest = chestQueue[0];
      if (!chest) return;
      chest.levels.forEach(level => dismissed.add(level));
      set({ chestQueue: chestQueue.slice(1) });
      if (userId) void markResaleChestsSeen(chest.levels).catch(() => {
        if (epoch !== businessEpoch) return;
        chest.levels.forEach(level => dismissed.delete(level));
        get().notify('No se pudo guardar que viste el cofre. Podrás verlo de nuevo.');
      });
    },

    async claimWallpaper(id) {
      const epoch = businessEpoch;
      const wallpaper = wallpaperById.get(id);
      const { storyProgress } = get();
      if (!wallpaper || wallpaper.level > storyProgress.highestLevel || storyProgress.claimedWallpapers.includes(id)) return;
      try {
        if (userId) await claimResaleWallpaper(id);
        if (epoch !== businessEpoch) return;
        set(state => ({
          storyProgress: {
            ...state.storyProgress,
            claimedWallpapers: [...new Set([...state.storyProgress.claimedWallpapers, id])],
          },
          notice: { message: 'Fondo desbloqueado en Galería.' },
        }));
      } catch {
        if (epoch !== businessEpoch) return;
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
