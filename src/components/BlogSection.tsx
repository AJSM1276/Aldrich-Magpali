import React from 'react';
import { PERSONAL_INFO } from '../data/portfolioData';
import { motion } from 'motion/react';
import { 
  staggerContainer, 
  fadeInUp, 
  fadeInScale 
} from '../utils/motionVariants';
import { 
  ExternalLink, 
  Sparkles, 
  BookOpen, 
  CheckCircle2, 
  Send
} from 'lucide-react';

interface BlogSectionProps {
  onOpenPost?: () => void;
}

export const BlogSection: React.FC<BlogSectionProps> = () => {
  const blogLink = PERSONAL_INFO.beehiivUrl || "https://aldrichmagpali-newsletter.beehiiv.com/";

  const highlights = [
    "100% Free & Open Access",
    "College App Tips & Tricks",
    "Scholarships, Fly-Ins & College Life",
    "No Spam, Unsubscribe Anytime"
  ];

  return (
    <motion.section 
      id="blog" 
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-80px" }}
      variants={staggerContainer(0.12, 0.05)}
      className="py-20 sm:py-28 bg-[#FAF8F5] dark:bg-[#0D0814] border-t border-stone-200/80 dark:border-stone-800/80 transition-colors duration-300"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <motion.div variants={fadeInUp} className="mb-12 space-y-3 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3E2B4E] dark:bg-[#E2C799]"></span>
            <span className="text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-stone-400">
              Writing & Field Notes
            </span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-[40px] text-stone-900 dark:text-white font-normal tracking-tight leading-tight">
            Essays, Guides & <span className="italic text-[#3E2B4E] dark:text-[#E2C799] font-normal">Blogs</span>
          </h2>
          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
            Long-form admissions playbooks, QuestBridge reflections, essay analyses, and dispatches published regularly.
          </p>
        </motion.div>

        {/* Hero Hub Card */}
        <motion.div variants={fadeInScale} className="p-7 sm:p-10 bg-white dark:bg-[#160E21] border border-stone-200/90 dark:border-stone-800 rounded-2xl shadow-2xs space-y-8 transition-colors">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-8 border-b border-stone-100 dark:border-stone-800/80">
            <div className="space-y-4 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider bg-[#FAF5ED] dark:bg-[#251B2E] text-[#4A3B22] dark:text-[#E2C799] border border-[#E5DAC6] dark:border-[#4E3862] px-3 py-1 rounded-full flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#876834] dark:text-[#E2C799]" />
                  About the Blog
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400 font-serif italic">
                  Free Dispatches & Insights
                </span>
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-white leading-snug">
                Admissions Strategy, Reflections & Practical College Guides
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                A public newsletter and blog dedicated to demystifying selective college admissions. I share step-by-step QuestBridge match strategies, personal statement deconstructions, Common App advice, and candid reflections on navigating higher education as a first-generation student.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
              <a
                id="blog-hub-primary-btn"
                href={blogLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#241D2B] dark:bg-[#3E2B4E] hover:bg-[#382B42] dark:hover:bg-[#4E3862] text-white text-xs sm:text-sm font-medium rounded-xl shadow-2xs transition-all cursor-pointer hover:scale-101"
              >
                <Send className="w-4 h-4 text-stone-300 dark:text-[#FAF5ED]" />
                <span>Read Articles & Subscribe</span>
                <ExternalLink className="w-3.5 h-3.5 ml-0.5 opacity-80" />
              </a>
            </div>
          </div>

          {/* Highlights checklist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
            {highlights.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 font-medium bg-[#FAF7F2] dark:bg-[#1E1528] p-3 rounded-xl border border-stone-200/60 dark:border-stone-800">
                <CheckCircle2 className="w-4 h-4 text-[#3E2B4E] dark:text-[#E2C799] shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </motion.div>

      </div>
    </motion.section>
  );
};

