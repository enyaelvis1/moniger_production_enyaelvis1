import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { readAdminWorkspaceSupportContext } from "@/lib/admin-workspace-support";

const WORKSPACE_SELECTION_KEY_PREFIX = "moniger-selected-workspace:";

type WorkspaceSelectionContextValue = {
  selectionReady: boolean;
  selectedBusinessId: string | null;
  setSelectedBusinessId: (businessId: string) => void;
};

const WorkspaceSelectionContext = createContext<WorkspaceSelectionContextValue>({
  selectionReady: false,
  selectedBusinessId: null,
  setSelectedBusinessId: () => undefined,
});

export const getWorkspaceSelectionStorageKey = (userId: string) => `${WORKSPACE_SELECTION_KEY_PREFIX}${userId}`;

export const resolveSelectedWorkspaceId = (workspaceIds: string[], requestedWorkspaceId: string | null) =>
  requestedWorkspaceId && workspaceIds.includes(requestedWorkspaceId) ? requestedWorkspaceId : workspaceIds[0] ?? null;

export const WorkspaceSelectionProvider = ({ children }: { children: ReactNode }) => {
  const { isAdminWorkspaceSupport, user, loading } = useAuth();
  const [selectedBusinessId, setSelectedBusinessIdState] = useState<string | null>(null);
  const [selectionReady, setSelectionReady] = useState(false);

  useEffect(() => {
    if (loading) {
      setSelectionReady(false);
      return;
    }

    if (!user) {
      setSelectedBusinessIdState(null);
      setSelectionReady(false);
      return;
    }

    if (isAdminWorkspaceSupport) {
      setSelectedBusinessIdState(readAdminWorkspaceSupportContext()?.businessId ?? null);
      setSelectionReady(true);
      return;
    }

    setSelectedBusinessIdState(window.localStorage.getItem(getWorkspaceSelectionStorageKey(user.id)));
    setSelectionReady(true);
  }, [isAdminWorkspaceSupport, loading, user]);

  const setSelectedBusinessId = (businessId: string) => {
    if (!user || !businessId || isAdminWorkspaceSupport) {
      return;
    }

    window.localStorage.setItem(getWorkspaceSelectionStorageKey(user.id), businessId);
    setSelectedBusinessIdState(businessId);
  };

  const resolvedSelectedBusinessId = isAdminWorkspaceSupport
    ? readAdminWorkspaceSupportContext()?.businessId ?? null
    : selectedBusinessId;

  return (
    <WorkspaceSelectionContext.Provider value={{ selectionReady, selectedBusinessId: resolvedSelectedBusinessId, setSelectedBusinessId }}>
      {children}
    </WorkspaceSelectionContext.Provider>
  );
};

export const useWorkspaceSelection = () => useContext(WorkspaceSelectionContext);
