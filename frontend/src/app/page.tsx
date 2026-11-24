"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import StepBusiness from "@/components/StepBusiness";
import StepPrompts from "@/components/StepPrompts";
import StepScanning from "@/components/StepScanning";
import StepResults from "@/components/StepResults";
import { useCheckPolling } from "@/hooks/useCheckPolling";
import { generatePrompts, startCheck, getCheck } from "@/lib/api";
import { BusinessInput, PromptItem, CheckStatusResponse } from "@/lib/types";

function SearchParamLoader({
  onLoadRun,
  onReset,
}: {
  onLoadRun: (runId: string) => void;
  onReset: () => void;
}) {
  const searchParams = useSearchParams();
  const runId = searchParams.get("run_id");

  useEffect(() => {
    if (runId) {
      onLoadRun(runId);
    } else {
      onReset();
    }
  }, [runId]);

  return null;
}

export default function Home() {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isLoadingPastRun, setIsLoadingPastRun] = useState(false);

  // Business Profile state
  const [business, setBusiness] = useState<BusinessInput>({
    name: "Bournvita Cafe",
    type: "Cafe",
    country: "India",
    country_code: "in",
    city: "Ahmedabad",
    area: "Prahladnagar",
    specialty: "Bournvita",
    extra: "Cozy student hangout with malt shakes and sandwiches",
    website: "https://www.bournvitacafe.in",
  });

  // Prompts state
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [promptCount, setPromptCount] = useState<number>(50);
  const [isGeneratingPrompts, setIsGeneratingPrompts] = useState(false);

  // Channel selections
  const [selectedChannels, setSelectedChannels] = useState<string[]>(["google", "ai_proxy"]);

  // Scanning state
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [finalCheckData, setFinalCheckData] = useState<CheckStatusResponse | null>(null);
  const isActivelyScanningRef = useRef<boolean>(false);

  // Polling hook
  const { data: pollingData, error: pollingError } = useCheckPolling(
    activeRunId,
    (completedData) => {
      setFinalCheckData(completedData);
      if (isActivelyScanningRef.current) {
        toast.success("Scan completed successfully!");
        isActivelyScanningRef.current = false;
      }
      setCurrentStep(4);
    }
  );

  // Step 1: Submit Business -> Generate Prompts
  const handleBusinessSubmit = async (bizData: BusinessInput, count: number = 35) => {
    setBusiness(bizData);
    setPromptCount(count);
    setIsGeneratingPrompts(true);
    try {
      const generated = await generatePrompts(bizData, count);
      setPrompts(generated);
      toast.success(`Collected ${generated.length} customer search prompts!`);
      setCurrentStep(2);
    } catch (err: any) {
      toast.error(err.message || "Failed to generate prompts. Please try again.");
    } finally {
      setIsGeneratingPrompts(false);
    }
  };

  // Step 2: Regenerate Prompts
  const handleRegeneratePrompts = async () => {
    setIsGeneratingPrompts(true);
    try {
      const generated = await generatePrompts(business, promptCount);
      setPrompts(generated);
      toast.success(`Refreshed ${generated.length} prompts!`);
    } catch (err: any) {
      toast.error(err.message || "Failed to regenerate prompts.");
    } finally {
      setIsGeneratingPrompts(false);
    }
  };

  // Step 2 -> Step 3: Start Scan
  const handleStartScan = async () => {
    if (prompts.length === 0) {
      toast.error("Please ensure at least one prompt is present.");
      return;
    }
    if (selectedChannels.length === 0) {
      toast.error("Please select at least one search channel.");
      return;
    }

    try {
      isActivelyScanningRef.current = true;
      toast.loading("Initiating live search scan...", { id: "start-scan" });
      const runId = await startCheck(business, prompts, selectedChannels, true);
      toast.dismiss("start-scan");
      setActiveRunId(runId);
      setCurrentStep(3);
    } catch (err: any) {
      isActivelyScanningRef.current = false;
      toast.dismiss("start-scan");
      toast.error(err.message || "Failed to start visibility scan.");
    }
  };

  // Load Past Scan from URL / History
  const handleLoadPastRun = async (runId: string) => {
    isActivelyScanningRef.current = false;
    toast.dismiss();
    setIsLoadingPastRun(true);
    try {
      const data = await getCheck(runId);
      if (data.business) setBusiness(data.business);
      if (data.channels) setSelectedChannels(data.channels);
      setFinalCheckData(data);
      if (data.status === "done") {
        setActiveRunId(null);
        setCurrentStep(4);
      } else {
        isActivelyScanningRef.current = true;
        setActiveRunId(runId);
        setCurrentStep(3);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load audit results.");
    } finally {
      setIsLoadingPastRun(false);
    }
  };

  // Step 4: Run Again / Reset for New Check
  const handleRunAgain = () => {
    isActivelyScanningRef.current = false;
    toast.dismiss();
    setActiveRunId(null);
    setFinalCheckData(null);
    setPrompts([]);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
    }
    setCurrentStep(1);
  };

  useEffect(() => {
    const handleReset = () => {
      handleRunAgain();
    };
    window.addEventListener("reset-new-check", handleReset);
    return () => window.removeEventListener("reset-new-check", handleReset);
  }, []);

  const stepsList = [
    { number: 1, label: "Business" },
    { number: 2, label: "Prompts" },
    { number: 3, label: "Scanning" },
    { number: 4, label: "Results" },
  ];

  return (
    <div className="space-y-8">
      <Suspense fallback={null}>
        <SearchParamLoader onLoadRun={handleLoadPastRun} onReset={handleRunAgain} />
      </Suspense>

      {/* Loading overlay when loading a past run */}
      {isLoadingPastRun && (
        <div className="py-16 text-center space-y-3 glass-panel rounded-2xl max-w-md mx-auto">
          <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-white">Loading visibility audit report...</p>
          <p className="text-xs text-slate-400">Retrieving ranking benchmarks and competitor analysis</p>
        </div>
      )}

      {/* Stepper Navigation Bar */}
      <div className="max-w-xl mx-auto py-2">
        <div className="flex items-center justify-between relative">
          {/* Background Connecting Line */}
          <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-0.5 bg-white/10 z-0" />
          
          {/* Active Highlight Line */}
          <div
            className="absolute left-6 top-1/2 -translate-y-1/2 h-0.5 bg-gradient-to-r from-indigo-500 to-cyan-400 z-0 transition-all duration-500"
            style={{
              width: `${((currentStep - 1) / (stepsList.length - 1)) * 90}%`,
            }}
          />

          {stepsList.map((step) => {
            const isActive = currentStep === step.number;
            const isCompleted = currentStep > step.number;

            return (
              <div
                key={step.number}
                className="relative z-10 flex flex-col items-center gap-1.5 cursor-default"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-heading font-bold text-xs transition-all duration-300 ${
                    isCompleted
                      ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/25"
                      : isActive
                      ? "bg-indigo-600 text-white ring-4 ring-indigo-500/25 shadow-lg shadow-indigo-500/40"
                      : "bg-slate-900 border border-white/10 text-slate-500"
                  }`}
                >
                  {isCompleted ? "✓" : step.number}
                </div>
                <span
                  className={`text-[11px] font-medium transition-colors ${
                    isActive
                      ? "text-white font-semibold"
                      : isCompleted
                      ? "text-emerald-400"
                      : "text-slate-500"
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dynamic Step Views */}
      <AnimatePresence mode="wait">
        {currentStep === 1 && (
          <StepBusiness
            key="step-1"
            initialValues={business}
            onSubmit={handleBusinessSubmit}
            isLoading={isGeneratingPrompts}
          />
        )}

        {currentStep === 2 && (
          <StepPrompts
            key="step-2"
            business={business}
            prompts={prompts}
            setPrompts={setPrompts}
            selectedChannels={selectedChannels}
            setSelectedChannels={setSelectedChannels}
            onBack={() => setCurrentStep(1)}
            onStartScan={handleStartScan}
            onRegenerate={handleRegeneratePrompts}
            isRegenerating={isGeneratingPrompts}
          />
        )}

        {currentStep === 3 && (
          <StepScanning
            key="step-3"
            business={business}
            checkData={pollingData}
            error={pollingError}
            onRetry={handleStartScan}
          />
        )}

        {currentStep === 4 && (finalCheckData || pollingData) && (
          <StepResults
            key="step-4"
            checkData={finalCheckData || pollingData!}
            onRunAgain={handleRunAgain}
            onRescanLive={handleStartScan}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
