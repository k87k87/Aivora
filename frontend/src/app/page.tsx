"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import StepWebsite from "@/components/StepWebsite";
import StepProfile from "@/components/StepProfile";
import StepPrompts from "@/components/StepPrompts";
import StepScanning from "@/components/StepScanning";
import StepResults from "@/components/StepResults";
import { AppShell } from "@/components/AppShell";
import { useCheckPolling } from "@/hooks/useCheckPolling";
import { generatePrompts, startCheck, getCheck } from "@/lib/api";
import { BusinessProfile, PromptItem, CheckStatusResponse } from "@/lib/types";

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
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isLoadingPastRun, setIsLoadingPastRun] = useState(false);
  const [isViewingPastRun, setIsViewingPastRun] = useState(false);

  // Step 1: Website & Analysis State
  const [websiteUrl, setWebsiteUrl] = useState<string>("");
  const [pagesScanned, setPagesScanned] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Step 2: Extracted Business Profile
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [promptCount, setPromptCount] = useState<number>(35);
  const [isLoadingPrompts, setIsLoadingPrompts] = useState(false);

  // Step 3: Generated Prompts & Search Settings
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [depth, setDepth] = useState<"quick" | "deep">("deep");
  const [selectedChannels, setSelectedChannels] = useState<string[]>(["google", "ai_proxy"]);
  const [isRegeneratingPrompts, setIsRegeneratingPrompts] = useState(false);

  // Step 4 & 5: Scanning & Results State
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [finalCheckData, setFinalCheckData] = useState<CheckStatusResponse | null>(null);
  const isActivelyScanningRef = useRef<boolean>(false);

  // Polling hook for background check run
  const { data: pollingData, error: pollingError } = useCheckPolling(
    activeRunId,
    (completedData) => {
      setFinalCheckData(completedData);
      if (isActivelyScanningRef.current) {
        toast.success("Scan completed successfully!");
        isActivelyScanningRef.current = false;
      }
      setCurrentStep(5);
    }
  );

  // Auto-advance if queries are 100% complete for more than 12 seconds
  useEffect(() => {
    if (currentStep !== 4 || !pollingData) return;
    const { done = 0, total = 1 } = pollingData.progress || {};
    if (total > 0 && done >= total && pollingData.status !== "done") {
      const timer = setTimeout(() => {
        setFinalCheckData(pollingData);
        if (isActivelyScanningRef.current) {
          toast.success("Search scan finished! Loading results report...");
          isActivelyScanningRef.current = false;
        }
        setCurrentStep(5);
      }, 12000);
      return () => clearTimeout(timer);
    }
  }, [currentStep, pollingData]);

  // Step 1 -> Step 2: Website Analyzed Callback
  const handleWebsiteAnalyzed = (
    extractedProfile: BusinessProfile,
    url: string,
    pages: string[],
    warns: string[]
  ) => {
    setProfile(extractedProfile);
    setWebsiteUrl(url);
    setPagesScanned(pages);
    setWarnings(warns);
    toast.success(`Discovered profile for ${extractedProfile.business_name}!`);
    setCurrentStep(2);
  };

  // Step 2 -> Step 3: Profile Approved -> Generate Prompts
  const handleProfileApproved = async (reviewedProfile: BusinessProfile, count: number = 35) => {
    setProfile(reviewedProfile);
    setPromptCount(count);
    setIsLoadingPrompts(true);
    try {
      const generated = await generatePrompts(reviewedProfile, count);
      setPrompts(generated);
      toast.success(`Generated ${generated.length} customer search queries!`);
      setCurrentStep(3);
    } catch (err: any) {
      toast.error(err.message || "Failed to generate prompts. Please try again.");
    } finally {
      setIsLoadingPrompts(false);
    }
  };

  // Step 3: Regenerate Prompts
  const handleRegeneratePrompts = async (countOverride?: number) => {
    if (!profile) return;
    const countToUse = countOverride || promptCount;
    if (countOverride) setPromptCount(countOverride);
    setIsRegeneratingPrompts(true);
    try {
      const generated = await generatePrompts(profile, countToUse);
      setPrompts(generated);
      toast.success(`Refreshed ${generated.length} customer prompts!`);
    } catch (err: any) {
      toast.error(err.message || "Failed to regenerate prompts.");
    } finally {
      setIsRegeneratingPrompts(false);
    }
  };

  // Step 3 -> Step 4: Start Scan
  const handleStartScan = async () => {
    if (!profile) {
      toast.error("Business profile missing.");
      return;
    }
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
      setIsViewingPastRun(false);
      toast.loading("Initiating live search scan...", { id: "start-scan" });
      const runId = await startCheck(websiteUrl, profile, prompts, selectedChannels, depth);
      toast.dismiss("start-scan");
      setActiveRunId(runId);
      setCurrentStep(4);
    } catch (err: any) {
      isActivelyScanningRef.current = false;
      toast.dismiss("start-scan");
      toast.error(err.message || "Failed to start visibility scan.");
    }
  };

  // Load Past Scan from URL / History
  const handleLoadPastRun = async (runId: string) => {
    isActivelyScanningRef.current = false;
    setIsViewingPastRun(true);
    toast.dismiss();
    setIsLoadingPastRun(true);
    try {
      const data = await getCheck(runId);
      if (data.website_url) setWebsiteUrl(data.website_url);
      if (data.profile) {
        setProfile(data.profile);
      } else if (data.business) {
        setProfile({
          business_name: data.business.name || "",
          business_type: data.business.type || "",
          offerings: [data.business.specialty || ""].filter(Boolean),
          signature_products: [],
          target_audience: [],
          location: {
            country: data.business.country || "",
            country_code: data.business.country_code || "",
            city: data.business.city || "",
            area: data.business.area || "",
            is_online_only: false,
          },
          price_level: "$$",
          unique_points: [data.business.extra || ""].filter(Boolean),
          keywords: [],
          language: "en",
          confidence: 0.9,
        });
      }
      if (data.channels) setSelectedChannels(data.channels);
      setFinalCheckData(data);
      if (data.status === "done") {
        setActiveRunId(null);
        setCurrentStep(5);
      } else {
        isActivelyScanningRef.current = true;
        setActiveRunId(runId);
        setCurrentStep(4);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load audit results.");
    } finally {
      setIsLoadingPastRun(false);
    }
  };

  // Step 5: Run Again / Reset for New Check
  const handleRunAgain = () => {
    isActivelyScanningRef.current = false;
    setIsViewingPastRun(false);
    toast.dismiss();
    setActiveRunId(null);
    setFinalCheckData(null);
    setPrompts([]);
    setProfile(null);
    setWebsiteUrl("");
    setPagesScanned([]);
    setWarnings([]);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
    }
    setCurrentStep(1);
  };

  const hasResultsData = Boolean(
    finalCheckData ||
    (pollingData?.progress?.total && pollingData.progress.done >= pollingData.progress.total)
  );

  const canAccessStep = (step: 1 | 2 | 3 | 4 | 5): boolean => {
    if (step === currentStep) return false;
    if (step === 4) return false; // Step 4 (Scanning) is a transient progress state, never manual click destination
    if (step === 1) return true;
    if (step === 2) return Boolean(profile);
    if (step === 3) return Boolean(profile && prompts.length > 0);
    if (step === 5) return hasResultsData;
    return false;
  };

  const handleStepClick = (step: 1 | 2 | 3 | 4 | 5) => {
    if (step === currentStep) return;
    if (step === 4) return; // Scanning is never a manual click destination
    if (step === 1) {
      setCurrentStep(1);
      return;
    }
    if (step === 2 && profile) {
      setCurrentStep(2);
      return;
    }
    if (step === 3 && profile && prompts.length > 0) {
      setCurrentStep(3);
      return;
    }
    if (step === 5 && (finalCheckData || pollingData)) {
      if (pollingData && !finalCheckData) setFinalCheckData(pollingData);
      setCurrentStep(5);
      return;
    }
  };

  return (
    <AppShell
      currentStep={currentStep}
      onStepClick={handleStepClick}
      canAccessStep={canAccessStep}
      isPastRun={isViewingPastRun}
      onStartNewCheck={handleRunAgain}
    >
      <Suspense fallback={null}>
        <SearchParamLoader onLoadRun={handleLoadPastRun} onReset={handleRunAgain} />
      </Suspense>

      {/* Loading overlay when loading a past run */}
      {isLoadingPastRun && (
        <div className="py-24 text-center space-y-3 ink-card max-w-md mx-auto p-8">
          <Loader2 className="w-8 h-8 text-signal animate-spin mx-auto" />
          <p className="text-sm font-semibold text-foreground">Loading visibility audit report...</p>
          <p className="text-xs text-muted-foreground">
            Retrieving ranking benchmarks and competitor analysis
          </p>
        </div>
      )}

      {/* Step View Rendering */}
      {!isLoadingPastRun && (
        <AnimatePresence mode="wait">
          {currentStep === 1 && (
            <StepWebsite
              key="step-website"
              initialUrl={websiteUrl}
              onAnalyzed={handleWebsiteAnalyzed}
            />
          )}

          {currentStep === 2 && profile && (
            <StepProfile
              key="step-profile"
              initialProfile={profile}
              websiteUrl={websiteUrl}
              pagesScanned={pagesScanned}
              warnings={warnings}
              onContinue={handleProfileApproved}
              onBack={() => setCurrentStep(1)}
              isLoadingPrompts={isLoadingPrompts}
              initialPromptCount={promptCount}
            />
          )}

          {currentStep === 3 && profile && (
            <StepPrompts
              key="step-prompts"
              profile={profile}
              prompts={prompts}
              setPrompts={setPrompts}
              selectedChannels={selectedChannels}
              setSelectedChannels={setSelectedChannels}
              depth={depth}
              setDepth={setDepth}
              onBack={() => setCurrentStep(2)}
              onStartScan={handleStartScan}
              onRegenerate={handleRegeneratePrompts}
              isRegenerating={isRegeneratingPrompts}
              promptCount={promptCount}
              setPromptCount={setPromptCount}
            />
          )}

          {currentStep === 4 && (
            <StepScanning
              key="step-scanning"
              websiteUrl={websiteUrl}
              profile={profile}
              checkData={pollingData || finalCheckData}
              error={pollingError}
              onRetry={handleStartScan}
              onViewResults={() => {
                if (pollingData && !finalCheckData) setFinalCheckData(pollingData);
                setCurrentStep(5);
              }}
            />
          )}

          {currentStep === 5 && (finalCheckData || pollingData) && (
            <StepResults
              key="step-results"
              checkData={finalCheckData || pollingData!}
              onRescanLive={handleStartScan}
            />
          )}
        </AnimatePresence>
      )}
    </AppShell>
  );
}
