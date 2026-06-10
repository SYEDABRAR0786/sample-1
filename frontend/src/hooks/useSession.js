import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../utils/api';

export default function useSession() {
  const [session, setSession] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const pollIntervalRef = useRef(null);
  const countdownIntervalRef = useRef(null);

  const fetchSession = useCallback(async () => {
    try {
      setError(null);
      const res = await api.get('/session/active');
      if (res.active) {
        setSession(res);
        setTimeRemaining(res.time_remaining_seconds || 0);
      } else {
        setSession(null);
        setTimeRemaining(0);
      }
    } catch (err) {
      console.error('Error fetching active session:', err);
      setError(err.message || 'Failed to check active session status');
      setSession(null);
      setTimeRemaining(0);
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll session data on mount and check status every 30 seconds
  useEffect(() => {
    fetchSession();

    pollIntervalRef.current = setInterval(() => {
      fetchSession();
    }, 30000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [fetchSession]);

  // Live countdown timer decrementing every second
  useEffect(() => {
    if (session && timeRemaining > 0) {
      countdownIntervalRef.current = setInterval(() => {
        setTimeRemaining(prev => {
          if (prev <= 1) {
            clearInterval(countdownIntervalRef.current);
            setSession(null); // End session locally
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };
  }, [session, timeRemaining]);

  const isActive = session !== null;
  const isExpiringSoon = timeRemaining > 0 && timeRemaining < 300; // less than 5 minutes

  return {
    session,
    timeRemaining,
    isActive,
    isExpiringSoon,
    loading,
    error,
    refetch: fetchSession
  };
}
