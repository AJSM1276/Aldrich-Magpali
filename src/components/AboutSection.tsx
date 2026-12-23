import React from 'react';
import { motion } from 'motion/react';
import { PERSONAL_INFO } from '../data/portfolioData';
import { 
  GraduationCap, 
  MapPin, 
  ArrowRight,
  Quote
} from 'lucide-react';

export const AboutSection: React.FC = () => {
  return (
    <motion.section
      id="about"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.5 }}
      className="py-20 sm:py-28 border-t border-stone-200/60 dark:border-stone-800/80 transition-colors duration-300"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16">
        
        {/* Section Header */}
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3E2B4E] dark:bg-[#E2C799]"></span>
            <span className="text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-stone-400">
              About Me & Background
            </span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-[40px] text-stone-900 dark:text-white font-normal tracking-tight leading-tight">
            Bridging the gap between <span className="italic text-[#3E2B4E] dark:text-[#E2C799] font-normal">dreams and reality</span>.
          </h2>
          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
            A glimpse into my academic background, research curiosities, and the story that drives my college prep and admissions mentoring.
          </p>
        </div>

        {/* Narrative Grid: Open Story (Left) + Refined Info Column (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          
          {/* Main Story & Academic Focus (Left - Open Layout) */}
          <div className="lg:col-span-7 space-y-8">
            
            {/* Story Paragraphs */}
            <div className="space-y-5 text-sm sm:text-base text-stone-700 dark:text-stone-300 leading-relaxed">
              <p>
                I am an incoming first-year student at <strong className="text-stone-900 dark:text-white font-semibold">Williams College ('30)</strong> and a <strong className="text-stone-900 dark:text-white font-semibold">QuestBridge National College Match Scholar</strong> from Prince George’s County, Maryland. As an independent college prep mentor, I help students across the country master the Common App, QuestBridge Match, and selective college applications.
              </p>
              <p>
                Growing up in a working-class immigrant household in Greenbelt, MD, the world of elite college admissions felt distant and impenetrable. Without private college counselors, legacy connections, or generational wealth, I had to teach myself how to decipher CSS Profile tax forms, craft compelling narrative essays, and secure all-expenses-paid fly-in travel grants.
              </p>
              <p>
                That experience ignited my conviction that <em className="text-stone-900 dark:text-white font-medium">talent is universal, but access to information is not</em>. Today, I combine cognitive science frameworks with candid, line-by-line editorial feedback to coach applicants through every step of their college prep journey, from personal statement brainstorming to final submission.
              </p>
            </div>

            {/* Academic Interests (Open Box with Subtle Border) */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#160E21] border border-stone-200/90 dark:border-stone-800 shadow-2xs space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                <GraduationCap className="w-4 h-4 text-[#876834] dark:text-[#E2C799]" />
                <span>Academic Pursuits & Research Interests</span>
              </div>
              <div className="space-y-1.5">
                <div className="text-base font-serif font-medium text-stone-900 dark:text-white">
                  Intended Major: Psychology and Pre-Medicine
                </div>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                  Deeply interested in how the human mind consolidates memory, the neurobiology of stress and learning, and how digital learning tools (like Tutorly) can democratize peer tutoring in public school districts.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {PERSONAL_INFO.secondaryInterests.map((interest, idx) => (
                  <span
                    key={idx}
                    className="text-xs font-medium px-3 py-1 rounded-lg bg-[#FAF5ED] dark:bg-[#251B2E] text-stone-700 dark:text-stone-300 border border-[#E5DAC6] dark:border-[#4E3862]"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            </div>

          </div>

          {/* Quick Facts & North Star (Right Column) */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Quick Profile Summary Box */}
            <div className="p-6 sm:p-7 bg-[#FAF5ED] dark:bg-[#160E21] border border-[#E5DAC6] dark:border-stone-800 rounded-2xl shadow-2xs space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#241D2B] dark:bg-[#3E2B4E] text-[#FAF5ED] font-serif font-medium text-base flex items-center justify-center shadow-2xs">
                  {PERSONAL_INFO.monogram}
                </div>
                <div>
                  <h3 className="font-serif text-base sm:text-lg font-medium text-stone-900 dark:text-white">
                    {PERSONAL_INFO.name}
                  </h3>
                  <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-stone-400" />
                    <span>Greenbelt, MD → Williamstown, MA</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E5DAC6] dark:border-stone-800 text-xs sm:text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-stone-500 dark:text-stone-400">High School</span>
                  <span className="font-medium text-stone-900 dark:text-white text-right">
                    Eleanor Roosevelt S/T Magnet
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-stone-500 dark:text-stone-400">College Match</span>
                  <span className="font-medium text-[#3E2B4E] dark:text-[#E2C799]">
                    Williams College '30
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-stone-500 dark:text-stone-400">Recognition</span>
                  <span className="font-medium text-stone-900 dark:text-white">
                    QuestBridge Match Scholar
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-stone-500 dark:text-stone-400">Projects Founded</span>
                  <span className="font-medium text-stone-900 dark:text-white">
                    Tutorly (2.6K+ Users)
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <a
                  href="#contact"
                  className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-[#251B2E] hover:bg-stone-50 dark:hover:bg-[#2F233A] text-stone-800 dark:text-stone-200 text-xs font-medium border border-stone-200 dark:border-stone-700/80 shadow-2xs flex items-center justify-center gap-2 transition-all text-center"
                >
                  <span>Get in Touch Directly</span>
                  <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                </a>
              </div>
            </div>

            {/* North Star Quote Callout */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#1A1224] border border-stone-200/90 dark:border-stone-800 text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed flex items-start gap-3 shadow-2xs">
              <Quote className="w-5 h-5 text-[#876834] dark:text-[#E2C799] shrink-0 mt-0.5" />
              <div>
                <strong className="block text-stone-900 dark:text-white font-medium mb-1">Guiding North Star:</strong>
                <p className="italic text-stone-600 dark:text-stone-300">
                  "Demystifying admissions isn't about teaching tricks—it's about teaching young people how to reflect with radical honesty and communicate their intellectual agency."
                </p>
              </div>
            </div>

          </div>

        </div>

      </div>
    </motion.section>
  );
};

