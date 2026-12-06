import { useCallback, useRef, useState } from 'react';

export type LongProcessStatus =
  | 'idle'
  | 'running'
  | 'success'
  | 'error'
  | 'cancelled';

export interface LongProcessState {
  status: LongProcessStatus;
  /**
   * Persentase aktual 0–100 dari proses yang berjalan.
   * Bernilai null apabila proses tidak menyediakan persentase nyata (indeterminate).
   */
  progress: number | null;
  /** Informasi langkah proses saat ini */
  statusDetail: string;
  /** Pesan error jika status === 'error' */
  errorMessage: string | null;
}

export interface LongProcessControls {
  /** Perbarui persentase aktual (0–100) dari proses nyata */
  setProgress: (value: number | null) => void;
  /** Perbarui teks informasi langkah proses */
  setStatusDetail: (detail: string) => void;
  /** Signal pembatalan jika proses mendukung cancel */
  signal: AbortSignal;
}

export interface UseLongProcessReturn {
  state: LongProcessState;
  isRunning: boolean;
  /**
   * Jalankan proses panjang. Secara otomatis menolak permintaan duplikat
   * selama proses sebelumnya masih berjalan.
   */
  start: <T>(
    task: (controls: LongProcessControls) => Promise<T>,
    initialDetail?: string
  ) => Promise<T | undefined>;
  /** Batalkan proses yang sedang berjalan */
  cancel: () => void;
  /** Reset state kembali ke idle */
  reset: () => void;
}

const INITIAL_STATE: LongProcessState = {
  status: 'idle',
  progress: null,
  statusDetail: '',
  errorMessage: null,
};

export function useLongProcess(): UseLongProcessReturn {
  const [state, setState] = useState<LongProcessState>(INITIAL_STATE);
  const runningRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const start = useCallback(
    async <T,>(
      task: (controls: LongProcessControls) => Promise<T>,
      initialDetail = ''
    ): Promise<T | undefined> => {
      // Cegah permintaan duplikat selama proses berlangsung
      if (runningRef.current) return undefined;

      runningRef.current = true;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setState({
        status: 'running',
        progress: null,
        statusDetail: initialDetail,
        errorMessage: null,
      });

      const controls: LongProcessControls = {
        signal: controller.signal,
        setProgress: (value) => {
          if (controller.signal.aborted) return;
          if (value === null || !Number.isFinite(value)) {
            setState((prev) => ({ ...prev, progress: null }));
            return;
          }
          const clamped = Math.max(0, Math.min(100, Math.round(value)));
          setState((prev) => ({ ...prev, progress: clamped }));
        },
        setStatusDetail: (detail) => {
          if (controller.signal.aborted) return;
          setState((prev) => ({ ...prev, statusDetail: detail }));
        },
      };

      try {
        const result = await task(controls);

        if (controller.signal.aborted) {
          setState((prev) => ({ ...prev, status: 'cancelled' }));
          return undefined;
        }

        setState((prev) => ({
          ...prev,
          status: 'success',
          progress: prev.progress !== null ? 100 : null,
          errorMessage: null,
        }));

        return result;
      } catch (err) {
        if (controller.signal.aborted) {
          setState((prev) => ({ ...prev, status: 'cancelled' }));
          return undefined;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat memproses data.';

        setState((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: message,
        }));

        return undefined;
      } finally {
        runningRef.current = false;
        abortControllerRef.current = null;
      }
    },
    []
  );

  const cancel = useCallback(() => {
    if (!runningRef.current || !abortControllerRef.current) return;
    abortControllerRef.current.abort();
    runningRef.current = false;
    setState((prev) => ({
      ...prev,
      status: 'cancelled',
    }));
  }, []);

  const reset = useCallback(() => {
    if (runningRef.current) return;
    setState(INITIAL_STATE);
  }, []);

  return {
    state,
    isRunning: state.status === 'running',
    start,
    cancel,
    reset,
  };
}
