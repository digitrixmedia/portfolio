import React from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { usePortfolio } from '../contexts/PortfolioContext';
import { MeteorBackdropVfx } from './hero/MeteorBackdropVfx';

interface HeroSectionProps {
  onExploreWork: () => void;
  onContactClick: () => void;
  onOpenShowreel?: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreWork,
  onContactClick,
}) => {
  const { websiteSettings, profileSettings } = usePortfolio();

  const headingWords = (websiteSettings.heroHeading || 'I MAKE BRANDS IMPOSSIBLE TO IGNORE.').trim();

  return (
    <section
      id="home"
      className="relative min-h-screen flex flex-col justify-between pt-24 lg:pt-28 overflow-hidden bg-[#050506]"
    >
      {/* Main Split Hero Area */}
      <div className="relative flex-1 flex flex-col justify-between lg:justify-center w-full">
        {/* Left-Side Editorial Typography & CTAs */}
        <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-8 w-full py-8 lg:py-16">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="w-full lg:w-[48%] flex flex-col items-start"
          >
            {/* Top Indicator */}
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] sm:text-xs text-neutral-400 mb-7 uppercase tracking-[0.2em] font-mono">
              <span className="text-neutral-200">Digitrix Media</span>
              <span className="text-neutral-600">·</span>
              <span>{profileSettings.name}</span>
              <span className="text-neutral-600">/</span>
              <span className="text-neutral-400">{websiteSettings.availabilityText}</span>
            </div>

            {/* Main Headline */}
            {headingWords === 'I MAKE BRANDS IMPOSSIBLE TO IGNORE.' ? (
              <h1 className="font-display text-5xl sm:text-6xl xl:text-[5.25rem] font-black tracking-tight leading-[0.94] text-white uppercase text-balance mb-7">
                I MAKE BRANDS<br />
                <span className="text-white hover:text-accent transition-colors duration-300">
                  IMPOSSIBLE
                </span><br />
                <span className="text-gradient-lime">TO IGNORE.</span>
              </h1>
            ) : (
              <h1 className="font-display text-5xl sm:text-6xl xl:text-[5.25rem] font-black tracking-tight leading-[0.96] text-white uppercase text-balance mb-7">
                {headingWords}
              </h1>
            )}

            {/* Supporting Copy */}
            <p className="text-base sm:text-lg text-neutral-400 font-light max-w-md leading-relaxed mb-10">
              {websiteSettings.heroSubheading}
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-4 w-full sm:w-auto">
              <button
                onClick={onExploreWork}
                className="w-full sm:w-auto px-7 py-3.5 bg-accent text-black font-semibold text-xs uppercase tracking-widest hover:bg-white transition-all duration-200 flex items-center justify-center gap-2.5 group active:scale-[0.98]"
              >
                <span>Explore My Work</span>
                <ArrowDown className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5" />
              </button>

              <button
                onClick={onContactClick}
                className="w-full sm:w-auto px-7 py-3.5 bg-transparent text-neutral-100 border border-white/15 font-semibold text-xs uppercase tracking-widest hover:border-accent hover:text-accent transition-all duration-200 flex items-center justify-center gap-2 group active:scale-[0.98]"
              >
                <span>Let's Collaborate</span>
                <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </motion.div>
        </div>

        {/* Right-Half Full-Bleed Meteor VFX Stage (desktop right split, seamless band below text on mobile) */}
        <MeteorBackdropVfx accentColor={websiteSettings.accentColor || '#C8FF00'} />
      </div>

      {/* Marquee Ticker Divider */}
      <div className="relative z-10 w-full border-y border-white/[0.08] bg-[#080809] py-3 overflow-hidden select-none">
        <div className="flex items-center gap-8 text-xs font-mono tracking-widest uppercase text-neutral-400 whitespace-nowrap animate-marquee">
          <span>Digital Marketing</span>
          <span className="text-accent">·</span>
          <span>Graphic Design</span>
          <span className="text-accent">·</span>
          <span>Video Production</span>
          <span className="text-accent">·</span>
          <span>Cinematography</span>
          <span className="text-accent">·</span>
          <span>Reel Creation</span>
          <span className="text-accent">·</span>
          <span>Website Design</span>
          <span className="text-accent">·</span>
          <span>Creative Direction</span>
          <span className="text-accent">·</span>
          <span>AI Specialist</span>
          <span className="text-accent">·</span>
          <span>Event Management</span>
          <span className="text-accent">·</span>
          <span>Artist Management</span>
          <span className="text-accent">·</span>
          <span>Club &amp; Social Events</span>
          <span className="text-accent">·</span>
          <span>DJs &amp; Live Bookings</span>
          <span className="text-accent">·</span>
          <span>Digital Marketing</span>
          <span className="text-accent">·</span>
          <span>Graphic Design</span>
          <span className="text-accent">·</span>
          <span>Cinematography</span>
        </div>
      </div>
    </section>
  );
};
