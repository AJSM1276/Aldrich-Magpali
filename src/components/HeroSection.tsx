import React from 'react';
import { PERSONAL_INFO } from '../data/portfolioData';
import { TiltCard } from './TiltCard';
import confetti from 'canvas-confetti';
import { motion } from 'motion/react';
import { 
  staggerContainer, 
  fadeInUp, 
  fadeInLeft, 
  fadeInRight 
} from '../utils/motionVariants';
import { 
  ArrowRight, 
  BookOpen, 
  MapPin, 
  Sparkles, 
  Award,
  Check
} from 'lucide-react';

interface HeroSectionProps {
  onOpenTutorly: () => void;
  onOpenQuestBridgeGuide: () => void;
  onExploreMission: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onOpenQuestBridgeGuide,
}) => {
  const triggerMatchConfetti = () => {
    confetti({
      particleCount: 60,
      spread: 60,
      origin: { y: 0.6 },
      colors: ['#3E2B4E', '#876834', '#D4C3A3', '#EAE2F2', '#A99B87']
    });
  };

  return (
    <motion.section 
      id="hero"
      initial="hidden"
      animate="visible"
      variants={staggerContainer(0.1, 0.05)}
      className="relative pt-24 pb-14 sm:pt-32 sm:pb-20 md:pt-36 md:pb-24 overflow-hidden transition-colors duration-300"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Asymmetric 2-Column Desktop Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          
          {/* Main Narrative Column (Left) */}
          <motion.div 
            variants={fadeInLeft}
            className="lg:col-span-7 space-y-6 sm:space-y-7"
          >
            
            {/* Eyebrow & Badges */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button 
                  id="hero-badge-qb"
                  onClick={triggerMatchConfetti}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FAF5ED] dark:bg-[#251B2E] border border-[#E5DAC6] dark:border-[#4E3862] rounded-full text-xs font-semibold text-[#4A3B22] dark:text-[#E2C799] shadow-2xs hover:bg-[#F3ECE0] dark:hover:bg-[#2F223B] transition-colors cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5 text-[#876834] dark:text-[#E2C799]" />
                  <span>QuestBridge Match Scholar</span>
                </button>
                
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 rounded-full text-xs text-stone-600 dark:text-stone-300 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500" />
                  <span>Williams '30 • MD</span>
                </div>
              </div>

              {/* Mobile-only compact mini avatar linking to LinkedIn */}
              <div className="lg:hidden shrink-0">
                <a
                  href="https://www.linkedin.com/in/aldrich-magpali/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Connect with Aldrich on LinkedIn"
                  className="block w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden ring-2 ring-[#3E2B4E]/30 dark:ring-[#E2C799]/40 shadow-xs hover:opacity-90 hover:scale-105 transition-all cursor-pointer"
                >
                  <img
                    src={PERSONAL_INFO.defaultAvatarUrl || "/aldrich_portrait.jpg"}
                    alt="Aldrich Magpali"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </a>
              </div>
            </div>

            {/* Typography Header */}
            <div className="space-y-3 sm:space-y-4">
              <span className="text-xs font-semibold tracking-widest uppercase text-[#3E2B4E] dark:text-[#E2C799] block">
                College Prep • Admissions Mentorship
              </span>
              
              <h1 className="font-serif text-3xl sm:text-5xl lg:text-[52px] text-stone-900 dark:text-white tracking-tight leading-[1.15] sm:leading-[1.12] font-normal">
                College Prep, Common App &{' '}
                <span className="italic text-[#3E2B4E] dark:text-[#E2C799] font-normal">QuestBridge Strategy.</span>
              </h1>
              
              <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed max-w-xl">
                Hello! My name is <strong className="font-semibold text-stone-900 dark:text-white">Aldrich Magpali</strong>, and I am a QuestBridge National College Match Scholar attending <strong className="text-stone-900 dark:text-white font-medium">Williams College</strong>—the #1 Liberal Arts College in the United States. I can best assist first-generation low-income students interested in pursuing STEM at a prestigious university.
              </p>
            </div>

            {/* Micro Pillars - Clean Minimalist Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-stone-300 bg-white dark:bg-[#160E21] p-2.5 rounded-xl border border-stone-200/80 dark:border-stone-800 shadow-2xs">
                <div className="w-4 h-4 rounded-full bg-[#EAE2F2] dark:bg-[#342443] flex items-center justify-center text-[#3E2B4E] dark:text-[#E2C799] shrink-0">
                  <Check className="w-2.5 h-2.5" />
                </div>
                <span className="leading-tight"><strong>QuestBridge:</strong> Ranked 7 schools, full-ride with no contribution</span>
              </div>

              <div className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-stone-300 bg-white dark:bg-[#160E21] p-2.5 rounded-xl border border-stone-200/80 dark:border-stone-800 shadow-2xs">
                <div className="w-4 h-4 rounded-full bg-[#FAF5ED] dark:bg-[#2E2319] flex items-center justify-center text-[#876834] dark:text-[#E2C799] shrink-0">
                  <Sparkles className="w-2.5 h-2.5" />
                </div>
                <span className="leading-tight"><strong>Track Record:</strong> 20+ students guided to top fly-ins & admits</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                id="hero-read-guide-btn"
                onClick={onOpenQuestBridgeGuide}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#241D2B] dark:bg-[#3E2B4E] hover:bg-[#382B42] dark:hover:bg-[#4E3862] text-white text-xs sm:text-sm font-medium rounded-xl shadow-2xs hover:scale-101 transition-all cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-stone-300 dark:text-[#FAF5ED]" />
                <span>Read QuestBridge Playbook</span>
              </button>

              <a
                id="hero-explore-products-btn"
                href="#services"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white dark:bg-[#1A1224] hover:bg-stone-50 dark:hover:bg-[#251B32] text-stone-800 dark:text-stone-200 text-xs sm:text-sm font-medium rounded-xl border border-stone-200/90 dark:border-stone-700/80 shadow-2xs transition-all cursor-pointer"
              >
                <span>Explore Products</span>
                <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
              </a>
            </div>

          </motion.div>

          {/* Desktop Portrait Showcase (Right) - Clickable to LinkedIn */}
          <motion.div 
            variants={fadeInRight}
            className="hidden lg:flex lg:col-span-5 justify-end"
          >
            <a
              href="https://www.linkedin.com/in/aldrich-magpali/"
              target="_blank"
              rel="noopener noreferrer"
              title="Connect with Aldrich on LinkedIn"
              className="block cursor-pointer group"
            >
              <TiltCard 
                id="hero-portrait-card"
                maxTilt={3} 
                scale={1.01}
                glareOpacity={0.06}
                className="w-full max-w-[320px] rounded-2xl bg-white dark:bg-[#160E21] p-3 shadow-xs border border-stone-200/90 dark:border-stone-800 group-hover:border-stone-400/80 dark:group-hover:border-[#E2C799]/40 transition-colors"
              >
                {/* Photo */}
                <div className="relative aspect-4/5 w-full rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-900">
                  <img
                    src={PERSONAL_INFO.defaultAvatarUrl || "/aldrich_portrait.jpg"}
                    alt="Aldrich Jad S. Magpali"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-103"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />

                  <div className="absolute bottom-2.5 left-3 right-3 text-white pointer-events-none">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[#DCC9A8]">
                      Williams College '30
                    </div>
                    <div className="text-sm font-serif font-medium text-white">
                      Aldrich Jad S. Magpali
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="pt-2 px-1 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>Eleanor Roosevelt HS '26</span>
                  <span className="font-semibold text-stone-700 dark:text-stone-300 group-hover:text-[#3E2B4E] dark:group-hover:text-[#E2C799] flex items-center gap-1 transition-colors">
                    <span>LinkedIn Profile</span>
                    <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </TiltCard>
            </a>
          </motion.div>

        </div>

        {/* Credibility & Statistics Horizontal Row */}
        <motion.div 
          variants={staggerContainer(0.08, 0.1)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          className="mt-12 sm:mt-16 pt-8 border-t border-stone-200/70 dark:border-stone-800/80"
        >
          {/* Integrated Clean Horizontal Stats Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 divide-y sm:divide-y-0 sm:divide-x divide-stone-200/60 dark:divide-stone-800">
            {PERSONAL_INFO.stats.map((stat, idx) => (
              <motion.div
                key={idx}
                variants={fadeInUp}
                className={`flex flex-col ${idx !== 0 ? 'sm:pl-6 lg:pl-8' : ''} ${idx > 1 ? 'pt-4 sm:pt-0' : ''}`}
              >
                <span className="text-xs uppercase tracking-wider font-semibold text-stone-400 dark:text-stone-500">
                  {stat.label}
                </span>
                <span className="text-2xl sm:text-3xl font-serif font-normal text-stone-900 dark:text-white my-1">
                  {stat.value}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {stat.detail}
                </span>
              </motion.div>
            ))}
          </div>
        </motion.div>

      </div>
    </motion.section>
  );
};



