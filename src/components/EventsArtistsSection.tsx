import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpRight,
  Calendar,
  Disc3,
  Mic2,
  Music,
  Sparkles,
  Users,
} from 'lucide-react';
import { Project } from '../types/portfolio';
import clubNightImg from '../assets/images/event_club_night_1798178033804.jpg';
import socialGalaImg from '../assets/images/event_social_gala_1798178035176.jpg';
import liveVocalistImg from '../assets/images/artist_live_vocalist_1798178035462.jpg';

interface EventsArtistsSectionProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onBookService: (serviceName: string) => void;
}

type ShowcaseTab = 'events' | 'artists';

const EVENT_KEYWORDS = ['event', 'club', 'social', 'gala', 'nightlife', 'party', 'concert', 'festival'];
const ARTIST_KEYWORDS = ['artist', 'dj', 'singer', 'vocalist', 'performer', 'talent', 'music', 'band'];

function matchesKeywords(project: Project, keywords: string[]): boolean {
  const haystack = [
    project.category,
    project.categoryName,
    ...(project.secondaryCategories || []),
    ...(project.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return keywords.some((kw) => haystack.includes(kw));
}

export const EventsArtistsSection: React.FC<EventsArtistsSectionProps> = ({
  projects,
  onSelectProject,
  onBookService,
}) => {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('events');

  const { eventProjects, artistProjects } = useMemo(() => {
    const events: Project[] = [];
    const artists: Project[] = [];
    projects.forEach((p) => {
      if (matchesKeywords(p, EVENT_KEYWORDS)) events.push(p);
      if (matchesKeywords(p, ARTIST_KEYWORDS)) artists.push(p);
    });
    return { eventProjects: events, artistProjects: artists };
  }, [projects]);

  const curatedEvents = [
    {
      id: 'curated-club',
      kicker: 'Nightlife · Club Hosting',
      title: 'Club Events & Afterparties',
      description:
        'Full-scale club night curation, venue partnerships, stage & lighting production, guestlist flow, and high-energy promotional rollouts built to pack the room.',
      details: 'Venue Sourcing · Sound & Lighting · Promotion · Crowd Management',
      image: clubNightImg,
      alt: 'Luxury underground club event with architectural lighting and crowd in motion',
      cta: 'Book a Club Event',
      serviceValue: 'Event Management (Club / Social)',
      icon: Sparkles,
    },
    {
      id: 'curated-social',
      kicker: 'Private · Social Experiences',
      title: 'Social Events & Launch Galas',
      description:
        'Tailored rooftop mixers, brand launch nights, private celebrations, and curated social gatherings combining atmosphere, hospitality, and cinematic event coverage.',
      details: 'Concept & Styling · Hospitality · Guest Experience · Event Reels',
      image: socialGalaImg,
      alt: 'Upscale evening rooftop social launch event with architectural lighting',
      cta: 'Plan a Social Event',
      serviceValue: 'Event Management (Club / Social)',
      icon: Users,
    },
  ];

  const curatedArtists = [
    {
      id: 'curated-djs',
      kicker: 'Electronic · Open Format',
      title: 'DJs & Touring Acts',
      description:
        'Booking, artist positioning, press kits, technical rider coordination, and full event promotion for resident DJs, headliners, and electronic selectors.',
      details: 'Bookings · Rider & Production · Visual Press Kits · Tour Strategy',
      cta: 'Book a DJ',
      serviceValue: 'Artist Management (DJ / Singer)',
      icon: Disc3,
      hasPhoto: false,
      image: '',
      alt: 'Minimal graphic artwork representing DJ decks and sound waves',
    },
    {
      id: 'curated-singers',
      kicker: 'Vocals · Live Stage',
      title: 'Singers & Live Performers',
      description:
        'End-to-end representation for solo vocalists, acoustic duos, and headline stage performers across clubs, private galas, corporate shows, and festivals.',
      details: 'Talent Bookings · Stage Direction · Brand Collabs · Social Growth',
      cta: 'Book a Singer',
      serviceValue: 'Artist Management (DJ / Singer)',
      icon: Mic2,
      hasPhoto: true,
      image: liveVocalistImg,
      alt: 'Live singer performing on an intimate moody stage under a dramatic spotlight',
    },
  ];

  return (
    <section
      id="events-artists"
      className="py-24 sm:py-32 bg-[#080808] border-b border-white/[0.08] relative overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-8">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12 pb-8 border-b border-white/[0.08]">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-accent uppercase tracking-widest mb-3">
              <span>03</span>
              <span>/</span>
              <span>Live Experiences & Talent</span>
            </div>
            <h2 className="font-display text-4xl sm:text-6xl font-black text-white tracking-tight uppercase text-balance">
              EVENTS &amp; ARTISTS.
            </h2>
            <p className="text-sm sm:text-base text-neutral-400 mt-3 max-w-xl font-light leading-relaxed">
              We plan, host, and produce high-energy club nights and social gatherings—and represent DJs, singers, and live performers end to end.
            </p>
          </div>

          {/* Clean Interactive Segmented Switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#111111] border border-white/[0.08] rounded-xl self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
                activeTab === 'events'
                  ? 'bg-accent text-black font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Club &amp; Social Events</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('artists')}
              className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
                activeTab === 'artists'
                  ? 'bg-accent text-black font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>Artists &amp; Talent</span>
            </button>
          </div>
        </div>

        {/* Dynamic Tab Content */}
        <AnimatePresence mode="wait">
          {activeTab === 'events' ? (
            <motion.div
              key="events-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="space-y-12"
            >
              {/* Core Event Offerings */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {curatedEvents.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <article
                      key={item.id}
                      className={`${
                        idx === 0 ? 'lg:col-span-7' : 'lg:col-span-5'
                      } group relative overflow-hidden rounded-2xl bg-[#101012] border border-white/[0.08] flex flex-col justify-between min-h-[420px]`}
                    >
                      <div className="relative h-64 sm:h-72 overflow-hidden bg-[#0c0c0e]">
                        <img
                          src={item.image}
                          alt={item.alt}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#101012] via-[#101012]/35 to-transparent pointer-events-none" />
                      </div>

                      <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs font-mono text-accent tracking-wider">
                            <Icon className="w-3.5 h-3.5" />
                            <span>{item.kicker}</span>
                          </div>
                          <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                            {item.title}
                          </h3>
                          <p className="text-sm text-neutral-400 font-light leading-relaxed">
                            {item.description}
                          </p>
                          <p className="text-xs text-neutral-500 pt-1">
                            {item.details}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-4">
                          <button
                            type="button"
                            onClick={() => onBookService(item.serviceValue)}
                            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white group-hover:text-accent transition-colors whitespace-nowrap"
                          >
                            <span>{item.cta}</span>
                            <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Live Firestore Event Case Studies (if admin adds projects in Event Management category) */}
              {eventProjects.length > 0 && (
                <div className="space-y-5 pt-4">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <h4 className="font-display text-lg font-bold text-white">
                      Recent Hosted Events
                    </h4>
                    <span className="text-xs font-mono text-neutral-500 tabular-nums">
                      {eventProjects.length} featured
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {eventProjects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => onSelectProject(proj)}
                        className="text-left group overflow-hidden rounded-xl bg-[#101012] border border-white/[0.08] hover:border-accent/60 transition-colors"
                      >
                        <div className="aspect-[16/10] overflow-hidden bg-[#151517]">
                          {proj.thumbnail ? (
                            <img
                              src={proj.thumbnail}
                              alt={proj.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-neutral-600 text-xs font-mono">
                              Event Highlight
                            </div>
                          )}
                        </div>
                        <div className="p-5 space-y-1.5">
                          <div className="text-[11px] font-mono text-accent">
                            {proj.category} · {proj.year || 'Live'}
                          </div>
                          <h5 className="font-display text-lg font-bold text-white group-hover:text-accent transition-colors truncate">
                            {proj.title}
                          </h5>
                          <p className="text-xs text-neutral-400 line-clamp-2 font-light">
                            {proj.description}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="artists-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="space-y-12"
            >
              {/* Core Artist Roster Categories */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                {curatedArtists.map((artist) => {
                  const Icon = artist.icon;
                  return (
                    <article
                      key={artist.id}
                      className="group relative overflow-hidden rounded-2xl bg-[#101012] border border-white/[0.08] flex flex-col justify-between min-h-[460px]"
                    >
                      <div className="relative h-72 sm:h-80 overflow-hidden bg-[#0b0c0d]">
                        {artist.hasPhoto ? (
                          <img
                            src={artist.image}
                            alt={artist.alt}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                          />
                        ) : (
                          <div className="relative w-full h-full flex items-center justify-center bg-[radial-gradient(ellipse_at_50%_45%,#1a211b_0%,#0c0d0f_52%,#070708_100%)] overflow-hidden">
                            {/* Architectural vinyl/deck concentric graphic for DJ roster */}
                            <svg
                              viewBox="0 0 360 360"
                              className="w-64 h-64 opacity-75 transition-transform duration-700 ease-out group-hover:rotate-12 group-hover:scale-105"
                              aria-hidden="true"
                            >
                              <circle cx="180" cy="180" r="142" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                              <circle cx="180" cy="180" r="118" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                              <circle cx="180" cy="180" r="94" fill="none" stroke="rgba(200,255,0,0.22)" strokeWidth="1.2" strokeDasharray="10 8" />
                              <circle cx="180" cy="180" r="70" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
                              <circle cx="180" cy="180" r="44" fill="#0d100c" stroke="rgba(200,255,0,0.55)" strokeWidth="1.5" />
                              <circle cx="180" cy="180" r="8" fill="#C8FF00" />
                              <line x1="180" y1="22" x2="180" y2="54" stroke="rgba(200,255,0,0.45)" strokeWidth="1.2" />
                              <line x1="180" y1="306" x2="180" y2="338" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                              <line x1="22" y1="180" x2="54" y2="180" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                              <line x1="306" y1="180" x2="338" y2="180" stroke="rgba(200,255,0,0.45)" strokeWidth="1.2" />
                            </svg>
                            <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between text-xs font-mono text-neutral-500">
                              <span>BPM · Sound · Stage</span>
                              <span className="text-accent">Active Roster</span>
                            </div>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#101012] via-[#101012]/25 to-transparent pointer-events-none" />
                      </div>

                      <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs font-mono text-accent tracking-wider">
                            <Icon className="w-3.5 h-3.5" />
                            <span>{artist.kicker}</span>
                          </div>
                          <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                            {artist.title}
                          </h3>
                          <p className="text-sm text-neutral-400 font-light leading-relaxed">
                            {artist.description}
                          </p>
                          <p className="text-xs text-neutral-500 pt-1">
                            {artist.details}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onBookService(artist.serviceValue)}
                            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white group-hover:text-accent transition-colors whitespace-nowrap"
                          >
                            <span>{artist.cta}</span>
                            <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Live Firestore Artists Roster (if admin adds projects in Artist Management category) */}
              {artistProjects.length > 0 && (
                <div className="space-y-5 pt-4">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <h4 className="font-display text-lg font-bold text-white">
                      Managed Artists &amp; Performers
                    </h4>
                    <span className="text-xs font-mono text-neutral-500 tabular-nums">
                      {artistProjects.length} active
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {artistProjects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => onSelectProject(proj)}
                        className="text-left group overflow-hidden rounded-xl bg-[#101012] border border-white/[0.08] hover:border-accent/60 transition-colors"
                      >
                        <div className="aspect-[4/5] overflow-hidden bg-[#151517]">
                          {proj.thumbnail ? (
                            <img
                              src={proj.thumbnail}
                              alt={proj.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-neutral-600 text-xs font-mono">
                              Artist Profile
                            </div>
                          )}
                        </div>
                        <div className="p-5 space-y-1.5">
                          <div className="text-[11px] font-mono text-accent">
                            {proj.category} · {proj.client}
                          </div>
                          <h5 className="font-display text-lg font-bold text-white group-hover:text-accent transition-colors truncate">
                            {proj.title}
                          </h5>
                          <p className="text-xs text-neutral-400 line-clamp-2 font-light">
                            {proj.description}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Direct Booking Strip */}
        <div className="mt-12 pt-8 border-t border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <p className="text-sm text-neutral-400 font-light">
            Hosting a club night, private social gathering, or booking a DJ or live singer?
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onBookService('Event Management (Club / Social)')}
              className="px-6 py-3 bg-accent text-black text-xs font-semibold uppercase tracking-wider hover:bg-white transition-colors whitespace-nowrap"
            >
              Book an Event
            </button>
            <button
              type="button"
              onClick={() => onBookService('Artist Management (DJ / Singer)')}
              className="px-6 py-3 bg-transparent border border-white/15 text-white text-xs font-semibold uppercase tracking-wider hover:border-accent hover:text-accent transition-colors whitespace-nowrap"
            >
              Book an Artist
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
