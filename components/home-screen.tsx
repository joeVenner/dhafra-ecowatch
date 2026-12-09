"use client";

import { useEffect, useRef } from "react";
import { Caravan } from "@/components/home/caravan";
import { Hero } from "@/components/home/hero";
import { ImpactNumbers } from "@/components/home/impact-numbers";
import { Features, HowItWorks, OpenDataAndStaff } from "@/components/home/landing-sections";
import { MyActivity } from "@/components/home/my-activity";
import { Onboarding } from "@/components/home/onboarding";
import { AiAtWork } from "@/components/home/ai-at-work";
import { WhyItMatters } from "@/components/home/why-it-matters";
import { preloadFaceDetector } from "@/lib/privacy/face-blur";

/**
 * Landing page: a full-width hero with "Report waste" first on every screen size, then the
 * live numbers, why it matters (sourced facts), how it works, and the ways in for staff.
 */
export function HomeScreen() {
  const heroHeading = useRef<HTMLHeadingElement>(null);

  // Start downloading the face-blur model while the reporter reads this screen.
  useEffect(() => {
    void preloadFaceDetector().catch(() => undefined);
  }, []);

  return (
    <div className="flex w-full flex-col gap-16 md:gap-24">
      <div className="flex flex-col gap-8">
        <Hero headingRef={heroHeading} />
        {/* empty:hidden: on return visits Onboarding renders nothing and must not leave a gap. */}
        <div className="mx-auto w-full max-w-5xl empty:hidden">
          <Onboarding returnFocusTo={heroHeading} />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-col empty:hidden">
        <ImpactNumbers />
      </div>
      <div className="flex flex-col gap-16 md:gap-20">
        <Caravan />
        <div className="mx-auto w-full max-w-5xl">
          <WhyItMatters />
        </div>
      </div>
      <AiAtWork />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 md:gap-24">
        <HowItWorks />
        <Features />
        <OpenDataAndStaff />
        {/* Last: it loads after first paint and must not push anything above it around. */}
        <MyActivity />
      </div>
    </div>
  );
}
