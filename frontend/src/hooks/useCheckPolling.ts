"use client";

import { useState, useEffect, useRef } from "react";
import { getCheck } from "@/lib/api";
import { CheckStatusResponse } from "@/lib/types";

export function useCheckPolling(runId: string | null, onComplete?: (data: CheckStatusResponse) => void) {
  const [data, setData] = useState<CheckStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!runId) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let isSubscribed = true;

    async function poll() {
      try {
        const result = await getCheck(runId!);
        if (!isSubscribed) return;

        setData(result);
        setLoading(false);

        if (result.status === "done") {
          if (onCompleteRef.current) {
            onCompleteRef.current(result);
          }
        } else if (result.status === "failed") {
          setError(result.error || "The scan encountered an unexpected error.");
        } else {
          // Continue polling every 700ms for rapid live updates
          timerRef.current = setTimeout(poll, 700);
        }
      } catch (err: any) {
        if (!isSubscribed) return;
        setError(err.message || "Failed to retrieve check status.");
        setLoading(false);
        // Retry polling in 3 seconds on transient network errors
        timerRef.current = setTimeout(poll, 3000);
      }
    }

    poll();

    return () => {
      isSubscribed = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [runId]);

  return {
    data,
    loading,
    error,
    isScanning: data ? data.status === "running" || data.status === "queued" : false,
    isDone: data ? data.status === "done" : false,
    isFailed: data ? data.status === "failed" : false,
  };
}
