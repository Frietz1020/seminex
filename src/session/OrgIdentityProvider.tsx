import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api, type OrgIdentity } from '../api/client';
import { useResource, type ResourceState } from '../hooks/useResource';
import { useSession } from './useSession';

interface OrgIdentityContextValue {
  state: ResourceState<OrgIdentity>;
  reload: () => void;
  /** Shows a saved change (such as a new avatar) everywhere immediately without waiting for a reload. */
  replace: (identity: OrgIdentity) => void;
}

const OrgIdentityContext = createContext<OrgIdentityContextValue | null>(null);

/** Loads the signed-in org member or adviser once and shares it with the org shell and pages. */
export function OrgIdentityProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const { state: loaded, reload } = useResource(() => api.getOrgIdentity(), session?.studentId ?? 'none');
  const [override, setOverride] = useState<{ base: OrgIdentity; identity: OrgIdentity } | null>(null);

  const state = useMemo<ResourceState<OrgIdentity>>(() => {
    if (loaded.status === 'success' && override && override.base === loaded.data) {
      return { ...loaded, data: override.identity };
    }
    return loaded;
  }, [loaded, override]);

  const replace = useCallback(
    (identity: OrgIdentity) => {
      if (loaded.status === 'success') setOverride({ base: loaded.data, identity });
    },
    [loaded],
  );

  const value = useMemo(() => ({ state, reload, replace }), [state, reload, replace]);
  return <OrgIdentityContext.Provider value={value}>{children}</OrgIdentityContext.Provider>;
}

export function useOrgIdentity(): OrgIdentityContextValue {
  const context = useContext(OrgIdentityContext);
  if (!context) throw new Error('useOrgIdentity must be used inside OrgIdentityProvider.');
  return context;
}

export function useOptionalOrgIdentity(): OrgIdentity | null {
  const context = useContext(OrgIdentityContext);
  return context?.state.status === 'success' ? context.state.data : null;
}