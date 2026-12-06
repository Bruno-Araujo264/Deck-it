import { useCallback, useEffect, useRef, useState } from 'react';

/** Impede envios duplicados e evita atualizar estado após sair da tela. */
export default function useAuthAction() {
  const locked = useRef(false);
  const mounted = useRef(true);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback(async (action) => {
    if (locked.current) return;
    locked.current = true;
    setError('');
    setLoading(true);
    try { await action(() => mounted.current); }
    catch (failure) { if (mounted.current) setError(failure.message); }
    finally { locked.current = false; if (mounted.current) setLoading(false); }
  }, []);
  return { isLoading, error, setError, run };
}
