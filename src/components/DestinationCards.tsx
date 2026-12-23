import React from 'react';
import { motion } from 'motion/react';
import { fadeInUp, staggerContainer } from '../utils/motionVariants';
import { ArrowRight, GraduationCap, Compass, BookOpen, Sparkles, CheckCircle2 } from 'lucide-react';

interface DestinationCardsProps {
  onOpenQuestBridgeGuide: () => void;
}

export const DestinationCards: React.FC<DestinationCardsProps> = ({
  onOpenQuestBridgeGuide
}) => {
  return (
    <section className="py-12 sm:py-16 transition-colors duration-300">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Title */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          variants={fadeInUp}
          className="text-center space-y-2 mb-8 sm:mb-10"
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-[#3E2B4E] dark:text-[#E2C799] block">
            Start Here
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl text-stone-900 dark:text-white font-normal tracking-tight">
            What are you looking for?
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 max-w-md mx-auto">
            Choose a pathway below to explore personalized mentorship or free admissions guides.
          </p>
        </motion.div>

        {/* Two Large Destination Cards */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          variants={staggerContainer(0.1, 0.05)}
          className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6"
        >
          
          {/* Card 1: College Prep & Essay Mentorship */}
          <motion.a
            variants={fadeInUp}
            href="#services"
            className="group relative p-7 sm:p-9 rounded-2xl bg-white dark:bg-[#160E21] border border-stone-200/90 dark:border-stone-800 shadow-2xs hover:shadow-md hover:border-stone-400/80 dark:hover:border-[#E2C799]/50 transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer"
          >
            {/* Subtle corner decorative tint */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#FAF5ED] dark:bg-[#251B2E] rounded-bl-full -z-0 opacity-60 group-hover:scale-110 transition-transform duration-500 pointer-events-none" />

            <div className="space-y-4 relative z-10">
              <div className="w-12 h-12 rounded-xl bg-[#2D2236] dark:bg-[#3E2B4E] text-[#DBCBB1] dark:text-[#FAF5ED] flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform duration-300">
                <GraduationCap className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#876834] dark:text-[#E2C799]" />
                  1-on-1 Mentorship & Reviews
                </span>
                <h3 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-white group-hover:text-[#3E2B4E] dark:group-hover:text-[#E2C799] transition-colors">
                  College Prep
                </h3>
              </div>

              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                Line-by-line Common App & QuestBridge essay audits, personalized school list strategy, and financial aid application navigation for ambitious applicants.
              </p>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#3E2B4E] dark:text-[#E2C799] shrink-0" />
                  <span>Comprehensive Common App & QB essay reviews</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#3E2B4E] dark:text-[#E2C799] shrink-0" />
                  <span>Need-based FGLI discounts & fee reductions available</span>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between text-xs font-semibold text-[#3E2B4E] dark:text-[#E2C799] relative z-10">
              <span>Explore Mentorship & Services</span>
              <div className="w-8 h-8 rounded-full bg-[#FAF5ED] dark:bg-[#251B2E] border border-[#E5DAC6] dark:border-[#4E3862] flex items-center justify-center group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </motion.a>

          {/* Card 2: Student Corner & Free Guides */}
          <motion.div
            variants={fadeInUp}
            onClick={onOpenQuestBridgeGuide}
            className="group relative p-7 sm:p-9 rounded-2xl bg-white dark:bg-[#160E21] border border-stone-200/90 dark:border-stone-800 shadow-2xs hover:shadow-md hover:border-stone-400/80 dark:hover:border-[#E2C799]/50 transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer"
          >
            {/* Subtle corner decorative tint */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#F5EFE6] dark:bg-[#20162B] rounded-bl-full -z-0 opacity-60 group-hover:scale-110 transition-transform duration-500 pointer-events-none" />

            <div className="space-y-4 relative z-10">
              <div className="w-12 h-12 rounded-xl bg-[#FAF5ED] dark:bg-[#251B2E] border border-[#E5DAC6] dark:border-[#4E3862] text-[#876834] dark:text-[#E2C799] flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform duration-300">
                <Compass className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <BookOpen className="w-3 h-3 text-[#3E2B4E] dark:text-[#E2C799]" />
                  Free Playbooks & Field Notes
                </span>
                <h3 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-white group-hover:text-[#3E2B4E] dark:group-hover:text-[#E2C799] transition-colors">
                  Student Corner
                </h3>
              </div>

              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                Free resources, step-by-step QuestBridge match playbooks, college fly-in guides, essay strategy breakdowns, and transparent reflections on college life.
              </p>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>100% Free QuestBridge Match Playbook</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Field notes, fly-in guides & admissions dispatches</span>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between text-xs font-semibold text-[#3E2B4E] dark:text-[#E2C799] relative z-10">
              <span>Open Free Strategy Playbook</span>
              <div className="w-8 h-8 rounded-full bg-[#FAF5ED] dark:bg-[#251B2E] border border-[#E5DAC6] dark:border-[#4E3862] flex items-center justify-center group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </motion.div>

        </motion.div>

      </div>
    </section>
  );
};
