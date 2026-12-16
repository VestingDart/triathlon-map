import { create } from 'zustand';

export type ToastKind = 'ok' | 'info' | 'warn' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  text?: string;
  action?: { label: string; run: () => void };
}

export interface ConfirmRequest {
  title: string;
  text?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

export interface ExportRequest {
  title: string;
  filename: string;
  mime: string;
  content: string;
  hint?: string;
}

interface UiState {
  toasts: Toast[];
  paletteOpen: boolean;
  moreOpen: boolean;
  onboardingOpen: boolean;
  confirm: ConfirmRequest | null;
  exportReq: ExportRequest | null;
  terrainCourseId: string | null;
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  setPalette: (v: boolean) => void;
  setMore: (v: boolean) => void;
  setOnboarding: (v: boolean) => void;
  openTerrain: (courseId: string | null) => void;
  setExport: (r: ExportRequest | null) => void;
}

let seq = 1;

export const useUi = create<UiState>((set, get) => ({
  toasts: [],
  paletteOpen: false,
  moreOpen: false,
  onboardingOpen: false,
  confirm: null,
  exportReq: null,
  terrainCourseId: null,
  pushToast: (t) => {
    const id = seq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    window.setTimeout(() => get().dismissToast(id), t.action ? 6500 : 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setPalette: (v) => set({ paletteOpen: v }),
  setMore: (v) => set({ moreOpen: v }),
  setOnboarding: (v) => set({ onboardingOpen: v }),
  openTerrain: (courseId) => set({ terrainCourseId: courseId }),
  setExport: (r) => set({ exportReq: r }),
}));

export const toast = (t: Omit<Toast, 'id'>) => useUi.getState().pushToast(t);

/** Promise-based confirm dialog (native confirm() is blocked in sandboxed frames) */
export function confirmDialog(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    useUi.setState({
      confirm: {
        ...opts,
        resolve: (ok) => {
          useUi.setState({ confirm: null });
          resolve(ok);
        },
      },
    });
  });
}

/** Open the export sheet: download + copy to clipboard */
export function exportFile(r: ExportRequest) {
  useUi.getState().setExport(r);
}
