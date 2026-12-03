import { create } from 'zustand';
import { supabase } from '../../shared/api/supabase';

const demoSession = 'revendi.demo.session';

function readDemoSession() {
  try { return sessionStorage.getItem(demoSession) === 'active'; }
  catch { return false; }
}

export const useAuth = create(set => ({
  account: undefined,
  demoLoggedIn: !supabase && readDemoSession(),
  setAccount: account => set(state => {
    if (!account) return state.account === account ? state : { account };
    const { id, email } = account;
    return state.account?.id === id && state.account.email === email ? state : { account: { id, email } };
  }),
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
