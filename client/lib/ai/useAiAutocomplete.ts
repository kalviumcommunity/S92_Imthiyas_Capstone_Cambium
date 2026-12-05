"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { generateRequestId, resolveApiV1Base } from "../http-client";

export interface AutocompleteResponse {
  prefix: string;
  completion: string;
  suggestions: string[];
  source: "gemini-1.5-flash" | "cambium-scholarly-rag";
  latencyMs: number;
  model: string;
}

export interface UseAiAutocompleteOptions {
  mode?: "search" | "copilot" | "keywords";
  context?: string;
  limit?: number;
  debounceMs?: number;
  initialValue?: string;
}

export function useAiAutocomplete(options: UseAiAutocompleteOptions = {}) {
  const {
    mode = "search",
    context = "",
    limit = 5,
    debounceMs = 200,
    initialValue = "",
  } = options;

  const [value, setValue] = useState<string>(initialValue);
  const [ghostText, setGhostText] = useState<string>("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [source, setSource] = useState<string>("gemini-1.5-flash");
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [isDegraded, setIsDegraded] = useState<boolean>(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef<number>(0);

  const generateClientFallback = useCallback(
    (prefix: string, currentMode: "search" | "copilot" | "keywords", maxItems: number) => {
      const defaults = [
        `${prefix} in contemporary literature`,
        `${prefix} empirical methodology and statistical validation`,
        `${prefix} comparative benchmarks across state-of-the-art baselines`,
        `${prefix} cross-institutional grant opportunities (NSF / NIH)`,
        `${prefix} peer-reviewed preprint archives on arXiv`,
      ];

      if (currentMode === "copilot") {
        const copilotCompletion =
          " under rigorous experimental conditions with statistically validated significance.";
        setGhostText(copilotCompletion);
        setSuggestions([
          `${prefix}${copilotCompletion}`,
          `${prefix} as demonstrated across our empirical findings.`,
        ]);
      } else {
        setGhostText(" in contemporary literature");
        setSuggestions(defaults.slice(0, maxItems));
      }
      setSource("cambium-scholarly-rag");
      setIsDegraded(true);
      setLatencyMs(4);
      setIsOpen(true);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  const updateValue = useCallback((nextValue: string) => {
    setValue(nextValue);
    if (nextValue.length < 2) {
      abortControllerRef.current?.abort();
      setGhostText("");
      setSuggestions([]);
      setIsOpen(false);
      setIsLoading(false);
      setSelectedIndex(-1);
    }
  }, []);

  const fetchCompletions = useCallback(
    async (prefixText: string) => {
      const clean = prefixText.trim().slice(0, 500);
      const boundedLimit = Math.max(1, Math.min(limit, 10));
      if (!clean) {
        setGhostText("");
        setSuggestions([]);
        setIsOpen(false);
        setIsLoading(false);
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqSeq = ++activeRequestIdRef.current;
      setIsLoading(true);

      const startTime = performance.now();
      const apiUrl = `${resolveApiV1Base()}/ai/autocomplete`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Request-Id": generateRequestId(),
      };
      if (typeof window !== "undefined") {
        const token = localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
      }

      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers,
          credentials: "include",
          signal: controller.signal,
          body: JSON.stringify({
            prefix: clean,
            context: context ? context.slice(0, 2000) : undefined,
            mode,
            limit: boundedLimit,
          }),
        });

        if (reqSeq !== activeRequestIdRef.current) return;

        if (res.ok) {
          const data: AutocompleteResponse = await res.json();
          setGhostText(data.completion || "");
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions.slice(0, boundedLimit) : []);
          setSource(data.source || "gemini-1.5-flash");
          setIsDegraded(false);
          setLatencyMs(Math.round(performance.now() - startTime));
          setIsOpen(Boolean(data.suggestions && data.suggestions.length > 0));
        } else {
          // Graceful client scholarly fallback if backend requires session or returns 5xx
          generateClientFallback(clean, mode, boundedLimit);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError" && reqSeq === activeRequestIdRef.current) {
          generateClientFallback(clean, mode, boundedLimit);
        }
      } finally {
        if (reqSeq === activeRequestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [context, mode, limit, generateClientFallback]
  );

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!value || value.length < 2) return;

    debounceTimerRef.current = setTimeout(() => {
      fetchCompletions(value);
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [value, debounceMs, fetchCompletions]);

  // Accept inline ghost text (Tab or Button click)
  const acceptGhostText = useCallback(() => {
    if (ghostText) {
      const full = value + ghostText;
      updateValue(full);
      setGhostText("");
      setIsOpen(false);
      return full;
    }
    return value;
  }, [value, ghostText, updateValue]);

  // Select dropdown item
  const selectSuggestion = useCallback(
    (item: string) => {
      updateValue(item);
      setGhostText("");
      setSuggestions([]);
      setIsOpen(false);
      setSelectedIndex(-1);
    },
    [updateValue]
  );

  // Keyboard navigation handler for inputs
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === "Tab" && ghostText) {
        e.preventDefault();
        acceptGhostText();
      } else if (e.key === "ArrowDown" && suggestions.length > 0) {
        e.preventDefault();
        setIsOpen(true);
        setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
      } else if (e.key === "ArrowUp" && suggestions.length > 0) {
        e.preventDefault();
        setIsOpen(true);
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
      } else if (e.key === "Enter" && selectedIndex >= 0 && suggestions[selectedIndex]) {
        e.preventDefault();
        selectSuggestion(suggestions[selectedIndex]);
      } else if (e.key === "Escape") {
        setIsOpen(false);
        setGhostText("");
      }
    },
    [ghostText, suggestions, selectedIndex, acceptGhostText, selectSuggestion]
  );

  return {
    value,
    setValue: updateValue,
    ghostText,
    suggestions,
    isLoading,
    source,
    latencyMs,
    isDegraded,
    isOpen,
    setIsOpen,
    selectedIndex,
    acceptGhostText,
    selectSuggestion,
    handleKeyDown,
  };
}
